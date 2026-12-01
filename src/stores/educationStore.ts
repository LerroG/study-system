import { create } from "zustand";
import type { StateCreator } from "zustand";
import { persist } from "zustand/middleware";
import { getPendingLesson } from "../core/planner";
import { getLocalDate } from "../core/planner/calendar";
import { defaultPlannerSettings, emptyPlannerData } from "../core/planner/defaults";
import { describeDataError, educationDataSchema, prioritySchema } from "../schemas/educationSchemas";
import { dailyLimitSchema, plannerSettingsSchema } from "../schemas/plannerSchemas";
import { acquireEducationStorageLock, educationStorageKey, indexedDbStorage, useEducationSaveStatus } from "../storage/indexedDbStorage";
import { educationSchemaVersion, migrateEducationData } from "../storage/migrations";
import type {
  Course, CourseFormData, EducationData, Lesson, LessonFormData, LessonStatus, Module,
  PlannedTask, Subject, SubjectFormData,
} from "../types";
import { selectEducationData } from "../utils/backup";
import { lessonStatusLabels } from "../utils/education";
import { appendOrderedItem, moveOrderedItem, removeOrderedItem } from "../utils/order";
import type { MoveDirection } from "../utils/order";
import { applyMaterialsChange, ensureTodayPlans, planUpdateTimestamp, regenerateToday, replaceDailyPlan } from "./plannerState";

type EducationResult = { ok: true } | { ok: false; error: string };
type EducationStore = EducationData & EducationActions;
export type PlannedTaskAction = "complete_task" | "complete_lesson" | "skipped" | "cancelled";

interface EducationActions {
  createSubject: (values: SubjectFormData) => EducationResult;
  updateSubject: (id: Subject["id"], values: SubjectFormData) => EducationResult;
  deleteSubject: (id: Subject["id"]) => EducationResult;
  toggleSubjectActive: (id: Subject["id"]) => EducationResult;
  createCourse: (subjectId: Subject["id"], values: CourseFormData) => EducationResult;
  updateCourse: (id: Course["id"], values: CourseFormData) => EducationResult;
  deleteCourse: (id: Course["id"]) => EducationResult;
  createModule: (courseId: Course["id"], title: string) => EducationResult;
  updateModule: (id: Module["id"], title: string) => EducationResult;
  deleteModule: (id: Module["id"]) => EducationResult;
  moveModule: (id: Module["id"], direction: MoveDirection) => EducationResult;
  createLesson: (moduleId: Module["id"], values: LessonFormData) => EducationResult;
  updateLesson: (id: Lesson["id"], values: LessonFormData) => EducationResult;
  deleteLesson: (id: Lesson["id"]) => EducationResult;
  moveLesson: (id: Lesson["id"], direction: MoveDirection) => EducationResult;
  updateLessonStatus: (id: Lesson["id"], status: LessonStatus) => EducationResult;
  ensureDailyPlan: () => void;
  updatePlannerSettings: (settings: unknown) => EducationResult;
  resetPlannerSettings: () => EducationResult;
  setTodayLimit: (minutes: number | null) => EducationResult;
  recalculateTodayPlan: () => EducationResult;
  updatePlannedTask: (date: string, id: string, action: PlannedTaskAction) => EducationResult;
  replaceEducationData: (data: unknown) => Promise<EducationResult>;
}

interface EducationSession {
  status: "loading" | "ready" | "error" | "blocked";
  message: string;
  replacing: boolean;
}

export const useEducationSession = create<EducationSession>()(() => ({
  status: "loading",
  message: "",
  replacing: false,
}));

export function emptyEducationData(): EducationData {
  return { subjects: [], courses: [], modules: [], lessons: [], ...emptyPlannerData() };
}

function getEditingError() {
  const { status, replacing } = useEducationSession.getState();
  if (replacing) return "Дождитесь завершения замены данных.";
  if (status !== "ready") return "Дождитесь восстановления учебных данных.";
}

function setRestorationError(error: unknown) {
  useEducationSession.setState({ status: "error", message: describeDataError(error, "Не удалось восстановить учебные данные.") });
}

export function getSubjectDeletionError(subject: Subject, courses: readonly Course[]) {
  if (courses.some((course) => course.subjectId === subject.id)) {
    return `Нельзя удалить направление «${subject.title}»: у него есть учебные программы.`;
  }
}

export function getCourseDeletionError(course: Course, modules: readonly Module[]) {
  if (modules.some((module) => module.courseId === course.id)) {
    return `Нельзя удалить программу «${course.title}»: в ней есть блоки.`;
  }
}

export function getModuleDeletionError(module: Module, lessons: readonly Lesson[]) {
  if (lessons.some((lesson) => lesson.moduleId === module.id)) {
    return `Нельзя удалить блок «${module.title}»: в нём есть уроки.`;
  }
}

function getLessonValidationError({ title, estimatedMinutes, status }: LessonFormData) {
  if (!title.trim()) return "Введите название";
  if (!Number.isSafeInteger(estimatedMinutes) || estimatedMinutes < 1) {
    return "Укажите продолжительность целым числом больше нуля";
  }
  if (!Object.hasOwn(lessonStatusLabels, status)) return "Выберите статус урока";
}

const createEducationStore: StateCreator<
  EducationStore, [], [["zustand/persist", unknown]]
> = (publish, get, api) => persist<EducationStore, [], [], unknown>((set, get) => ({
  ...emptyEducationData(),

  ensureDailyPlan: () => {
    if (getEditingError()) return;
    const state = get();
    const dailyPlans = ensureTodayPlans(state, new Date());
    if (dailyPlans !== state.dailyPlans) set({ dailyPlans });
  },

  updatePlannerSettings: (settings) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const parsed = plannerSettingsSchema.safeParse(settings);
    if (!parsed.success) {
      return { ok: false, error: describeDataError(parsed.error, "Некорректные настройки нагрузки.") };
    }
    set(regenerateToday(get(), { plannerSettings: parsed.data }, new Date()));
    return { ok: true };
  },

  resetPlannerSettings: () => get().updatePlannerSettings(defaultPlannerSettings()),

  setTodayLimit: (minutes) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    if (minutes !== null && !dailyLimitSchema.safeParse(minutes).success) {
      return { ok: false, error: "Укажите целое количество минут от 0 до 1440." };
    }
    const now = new Date();
    const date = getLocalDate(now);
    const dailyOverrides = { ...get().dailyOverrides };
    if (minutes === null) delete dailyOverrides[date];
    else dailyOverrides[date] = minutes;
    set(regenerateToday(get(), { dailyOverrides }, now));
    return { ok: true };
  },

  recalculateTodayPlan: () => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    set(regenerateToday(get(), {}, new Date()));
    return { ok: true };
  },

  updatePlannedTask: (date, id, action) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const now = new Date();
    if (date !== getLocalDate(now)) return { ok: false, error: "Редактировать можно только план на сегодня." };
    const state = get();
    const plan = state.dailyPlans.find((item) => item.date === date);
    const task = plan?.tasks.find((item) => item.id === id);
    if (!plan || !task) return { ok: false, error: "Задание не найдено в текущем плане." };
    const completing = action === "complete_lesson" || action === "complete_task";
    if (completing && task.status === "completed") return { ok: true };
    if (task.status !== "pending") return { ok: false, error: "Задание уже обработано." };
    const lesson = getPendingLesson(task, state);
    const updatedAt = planUpdateTimestamp(plan, now);
    const status = lesson ? (completing ? "completed" : action) : "cancelled";
    const updatedTask: PlannedTask = { ...task, status, completedAt: status === "completed" ? updatedAt : null };
    const next = { ...plan, updatedAt, tasks: plan.tasks.map((item) => item.id === id ? updatedTask : item) };
    const dailyPlans = replaceDailyPlan(state.dailyPlans, next);
    if (lesson && completing) {
      const lessonStatus = action === "complete_lesson" ? "completed" : "in_progress";
      const lessons = state.lessons.map((item): Lesson => item.id === lesson.id ? { ...item, status: lessonStatus } : item);
      set({ dailyPlans, lessons });
    } else {
      set({ dailyPlans });
    }
    return lesson ? { ok: true } : { ok: false, error: "Урок больше не доступен. Задание отменено." };
  },

  replaceEducationData: async (data) => {
    const { status, replacing } = useEducationSession.getState();
    if (replacing) return { ok: false, error: "Дождитесь завершения замены данных." };
    if (status !== "ready" && status !== "error") return { ok: false, error: "Хранилище пока недоступно." };

    const parsed = educationDataSchema.safeParse(data);
    if (!parsed.success) {
      return { ok: false, error: describeDataError(parsed.error, "Некорректные учебные данные.") };
    }

    useEducationSession.setState({ replacing: true });
    try {
      const snapshot = { ...parsed.data, dailyPlans: ensureTodayPlans(parsed.data, new Date()) };
      await indexedDbStorage.setItem(educationStorageKey, { state: snapshot, version: educationSchemaVersion });
      // Publish the committed snapshot without a second write through persist.
      publish(snapshot);
      useEducationSession.setState({ status: "ready", message: "" });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: describeDataError(error, "Не удалось заменить учебные данные.") };
    } finally {
      useEducationSession.setState({ replacing: false });
    }
  },

  createSubject: ({ title, description, priority }) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return { ok: false, error: "Введите название направления" };
    if (!prioritySchema.safeParse(priority).success) return { ok: false, error: "Выберите приоритет направления" };

    const subject: Subject = {
      id: crypto.randomUUID(),
      title: trimmedTitle,
      description: description.trim(),
      priority,
      isActive: true,
    };
    set({ subjects: [...get().subjects, subject] });
    return { ok: true };
  },

  updateSubject: (id, { title, description, priority }) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { subjects } = get();
    if (!subjects.some((subject) => subject.id === id)) return { ok: false, error: "Направление не найдено" };
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return { ok: false, error: "Введите название направления" };
    if (!prioritySchema.safeParse(priority).success) return { ok: false, error: "Выберите приоритет направления" };

    set({
      subjects: subjects.map((subject) => subject.id === id
        ? { ...subject, title: trimmedTitle, description: description.trim(), priority }
        : subject),
    });
    return { ok: true };
  },

  deleteSubject: (id) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { subjects, courses } = get();
    const subject = subjects.find((item) => item.id === id);
    if (!subject) return { ok: false, error: "Направление не найдено" };
    const error = getSubjectDeletionError(subject, courses);
    if (error) return { ok: false, error };

    set({ subjects: subjects.filter((item) => item.id !== id) });
    return { ok: true };
  },

  toggleSubjectActive: (id) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { subjects } = get();
    if (!subjects.some((subject) => subject.id === id)) return { ok: false, error: "Направление не найдено" };

    set(applyMaterialsChange(get(), {
      subjects: subjects.map((subject) => subject.id === id
        ? { ...subject, isActive: !subject.isActive }
        : subject),
    }, new Date()));
    return { ok: true };
  },

  createCourse: (subjectId, { title, description }) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { subjects, courses } = get();
    if (!subjects.some((subject) => subject.id === subjectId)) return { ok: false, error: "Направление не найдено" };
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return { ok: false, error: "Введите название" };

    const course: Course = { id: crypto.randomUUID(), subjectId, title: trimmedTitle, description: description.trim() };
    set({ courses: [...courses, course] });
    return { ok: true };
  },

  updateCourse: (id, { title, description }) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { courses } = get();
    if (!courses.some((course) => course.id === id)) return { ok: false, error: "Учебная программа не найдена" };
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return { ok: false, error: "Введите название" };

    set({
      courses: courses.map((course) => course.id === id
        ? { ...course, title: trimmedTitle, description: description.trim() }
        : course),
    });
    return { ok: true };
  },

  deleteCourse: (id) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { courses, modules } = get();
    const course = courses.find((item) => item.id === id);
    if (!course) return { ok: false, error: "Учебная программа не найдена" };
    const error = getCourseDeletionError(course, modules);
    if (error) return { ok: false, error };

    set({ courses: courses.filter((item) => item.id !== id) });
    return { ok: true };
  },

  createModule: (courseId, title) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { courses, modules } = get();
    if (!courses.some((course) => course.id === courseId)) return { ok: false, error: "Учебная программа не найдена" };
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return { ok: false, error: "Введите название" };

    const id = crypto.randomUUID();
    set({
      modules: appendOrderedItem(modules, (item) => item.courseId === courseId,
        (order) => ({ id, courseId, title: trimmedTitle, order })),
    });
    return { ok: true };
  },

  updateModule: (id, title) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { modules } = get();
    if (!modules.some((module) => module.id === id)) return { ok: false, error: "Блок не найден" };
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return { ok: false, error: "Введите название" };

    set({ modules: modules.map((module) => module.id === id ? { ...module, title: trimmedTitle } : module) });
    return { ok: true };
  },

  deleteModule: (id) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { modules, lessons } = get();
    const module = modules.find((item) => item.id === id);
    if (!module) return { ok: false, error: "Блок не найден" };
    const error = getModuleDeletionError(module, lessons);
    if (error) return { ok: false, error };

    set({ modules: removeOrderedItem(modules, (item) => item.courseId === module.courseId, id) });
    return { ok: true };
  },

  moveModule: (id, direction) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { modules } = get();
    const module = modules.find((item) => item.id === id);
    if (!module) return { ok: false, error: "Блок не найден" };
    const reordered = moveOrderedItem(modules, (item) => item.courseId === module.courseId, id, direction);
    if (reordered === modules) return { ok: false, error: "Блок нельзя переместить в выбранном направлении" };

    set({ modules: reordered });
    return { ok: true };
  },

  createLesson: (moduleId, values) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { modules, lessons } = get();
    if (!modules.some((module) => module.id === moduleId)) return { ok: false, error: "Блок не найден" };
    const error = getLessonValidationError(values);
    if (error) return { ok: false, error };

    const { title, description, estimatedMinutes, status } = values;
    const id = crypto.randomUUID();
    set({
      lessons: appendOrderedItem(lessons, (item) => item.moduleId === moduleId,
        (order) => ({ id, moduleId, title: title.trim(), description: description.trim(), order, estimatedMinutes, status })),
    });
    return { ok: true };
  },

  updateLesson: (id, values) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { lessons } = get();
    if (!lessons.some((lesson) => lesson.id === id)) return { ok: false, error: "Урок не найден" };
    const error = getLessonValidationError(values);
    if (error) return { ok: false, error };

    const { title, description, estimatedMinutes, status } = values;
    set(applyMaterialsChange(get(), {
      lessons: lessons.map((lesson) => lesson.id === id
        ? { ...lesson, title: title.trim(), description: description.trim(), estimatedMinutes, status }
        : lesson),
    }, new Date()));
    return { ok: true };
  },

  deleteLesson: (id) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { lessons } = get();
    const lesson = lessons.find((item) => item.id === id);
    if (!lesson) return { ok: false, error: "Урок не найден" };

    const remaining = removeOrderedItem(lessons, (item) => item.moduleId === lesson.moduleId, id);
    set(applyMaterialsChange(get(), { lessons: remaining }, new Date()));
    return { ok: true };
  },

  moveLesson: (id, direction) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { lessons } = get();
    const lesson = lessons.find((item) => item.id === id);
    if (!lesson) return { ok: false, error: "Урок не найден" };
    const reordered = moveOrderedItem(lessons, (item) => item.moduleId === lesson.moduleId, id, direction);
    if (reordered === lessons) return { ok: false, error: "Урок нельзя переместить в выбранном направлении" };

    set({ lessons: reordered });
    return { ok: true };
  },

  updateLessonStatus: (id, status) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const { lessons } = get();
    const lesson = lessons.find((item) => item.id === id);
    if (!lesson) return { ok: false, error: "Урок не найден" };
    if (!Object.hasOwn(lessonStatusLabels, status)) return { ok: false, error: "Выберите статус урока" };
    if (lesson.status === status) return { ok: true };

    set(applyMaterialsChange(get(), {
      lessons: lessons.map((item) => item.id === id ? { ...item, status } : item),
    }, new Date()));
    return { ok: true };
  },
}), {
  name: educationStorageKey,
  version: educationSchemaVersion,
  storage: indexedDbStorage,
  partialize: selectEducationData,
  skipHydration: true,
  migrate: migrateEducationData,
  merge: (persisted, current) => persisted === undefined
    ? current
    : { ...current, ...educationDataSchema.parse(persisted) },
  onRehydrateStorage: () => (_, error) => {
    if (error) setRestorationError(error);
  },
})(publish, get, api);

export const useEducationStore = create<EducationStore>()(createEducationStore);

let restoration: Promise<void> | undefined;
let ownsStorage = false;

export function restoreEducationData(): Promise<void> {
  if (restoration) return restoration;
  const { status, replacing } = useEducationSession.getState();
  if (status === "ready" || replacing) return Promise.resolve();

  useEducationSession.setState({ status: "loading", message: "" });
  restoration = (async () => {
    if (!ownsStorage) {
      try {
        ownsStorage = await acquireEducationStorageLock();
      } catch {
        useEducationSession.setState({ status: "blocked", message: "Не удалось получить доступ к локальному хранилищу." });
        return;
      }
      if (!ownsStorage) {
        useEducationSession.setState({ status: "blocked", message: "Study System уже открыт в другой вкладке. Закройте её и повторите загрузку." });
        return;
      }
    }

    await useEducationStore.persist.rehydrate();
    if (useEducationStore.persist.hasHydrated()) {
      useEducationSession.setState({ status: "ready" });
      useEducationStore.getState().ensureDailyPlan();
    }
  })().catch(setRestorationError).finally(() => {
    restoration = undefined;
  });
  return restoration;
}

export function retryEducationSave(): void {
  if (getEditingError()) return;
  if (useEducationSaveStatus.getState().status !== "error") return;
  void indexedDbStorage.setItem(educationStorageKey, {
    state: selectEducationData(useEducationStore.getState()),
    version: educationSchemaVersion,
  });
}
