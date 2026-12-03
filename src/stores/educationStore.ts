import { create } from "zustand";
import type { StateCreator } from "zustand";
import { persist } from "zustand/middleware";
import { reconcileExchanges } from "../core/assistant/exchange";
import { prepareImport } from "../core/curriculum/prepareImport";
import { getPendingLesson } from "../core/planner";
import { getLocalDate } from "../core/planner/calendar";
import { defaultPlannerSettings, emptyPlannerData } from "../core/planner/defaults";
import { emptySessionData, flagRestoredSession, pauseImportedSession } from "../core/sessions";
import { nextReviewSchedule } from "../core/sessions/reviews";
import { describeDataError, educationDataSchema, prioritySchema } from "../schemas/educationSchemas";
import { emptyAssistantData } from "../schemas/assistantSchemas";
import { dailyLimitSchema, plannerSettingsSchema } from "../schemas/plannerSchemas";
import { emptyLessonMaterials } from "../schemas/lessonMaterialSchemas";
import { acquireEducationStorageLock, educationStorageKey, indexedDbStorage, useEducationSaveStatus } from "../storage/indexedDbStorage";
import { educationSchemaVersion, migrateEducationData } from "../storage/migrations";
import type {
  Course, CourseFormData, EducationData, Lesson, LessonFormData, LessonStatus, Module,
  PlannedTask, Subject, SubjectFormData,
} from "../types";
import type { CurriculumImportOptions } from "../types/curriculum";
import { selectEducationData } from "../utils/backup";
import { lessonStatusLabels } from "../utils/education";
import { appendOrderedItem, moveOrderedItem, removeOrderedItem } from "../utils/order";
import type { MoveDirection } from "../utils/order";
import { applyMaterialsChange, buildDailyPlan, ensureTodayPlans, getReviewContext, planUpdateTimestamp, regenerateToday, replaceDailyPlan } from "../core/planner/state";
import { activeSessionError, getReviewScheduleChanges } from "../core/sessions/completion";
import { createSessionActions } from "./sessionActions";
import { createMaterialActions } from "./materialActions";
import { createAssistantActions } from "./assistantActions";
import { discardMaterialDrafts, useMaterialDrafts } from "./materialDrafts";

type EducationResult = { ok: true } | { ok: false; error: string };
type CurriculumImportResult = Exclude<EducationResult, { ok: true }> | {
  ok: true;
  counts: { subjects: number; courses: number; modules: number; lessons: number };
  completedLessonIds: string[];
};
type EducationStore = EducationData & EducationActions & ReturnType<typeof createSessionActions>
  & ReturnType<typeof createMaterialActions> & ReturnType<typeof createAssistantActions>;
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
  deleteLesson: (id: Lesson["id"], confirmMaterials?: boolean) => EducationResult;
  moveLesson: (id: Lesson["id"], direction: MoveDirection) => EducationResult;
  updateLessonStatus: (id: Lesson["id"], status: LessonStatus) => EducationResult;
  ensureDailyPlan: () => void;
  updatePlannerSettings: (settings: unknown) => EducationResult;
  resetPlannerSettings: () => EducationResult;
  setTodayLimit: (minutes: number | null) => EducationResult;
  recalculateTodayPlan: (preserveActiveSession?: boolean) => EducationResult;
  updatePlannedTask: (date: string, id: string, action: PlannedTaskAction, durationSeconds?: number) => EducationResult;
  replaceEducationData: (data: unknown) => Promise<EducationResult>;
  importCurriculum: (data: unknown, options: CurriculumImportOptions, preview: string) => Promise<CurriculumImportResult>;
  scheduleCompletedLessons: (lessonIds: readonly string[]) => Promise<EducationResult>;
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
  return {
    subjects: [], courses: [], modules: [], lessons: [],
    ...emptyPlannerData(), ...emptySessionData(), ...emptyLessonMaterials(), ...emptyAssistantData(),
  };
}

function getEditingError() {
  const { status, replacing } = useEducationSession.getState();
  if (replacing) return "Дождитесь завершения операции с учебными данными.";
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

function reconcileChange(current: EducationData, changes: Partial<EducationData>, now = new Date()) {
  const snapshot = { ...current, ...changes };
  const exchanges = reconcileExchanges(snapshot, now, !current.activeSession && !!changes.activeSession);
  return exchanges === snapshot.assistantExchanges ? changes : { ...changes, assistantExchanges: exchanges };
}

async function commitChanges(get: () => EducationStore, publish: (partial: Partial<EducationStore>) => void, changes: Partial<EducationData>) {
  useEducationSession.setState({ replacing: true });
  try {
    const current = selectEducationData(get());
    const next = reconcileChange(current, changes);
    const snapshot = { ...current, ...next };
    if (changes.assistantExchanges || changes.teachingInstructions) educationDataSchema.parse(snapshot);
    await indexedDbStorage.setItem(educationStorageKey, { state: snapshot, version: educationSchemaVersion });
    publish(next);
  } finally {
    useEducationSession.setState({ replacing: false });
  }
}

const createEducationStore: StateCreator<
  EducationStore, [], [["zustand/persist", unknown]]
> = (publish, get, api) => persist<EducationStore, [], [], unknown>((set, get) => ({
  ...emptyEducationData(),
  ...createSessionActions(get, (changes) => set(reconcileChange(get(), changes)), getEditingError),
  ...createMaterialActions(get, getEditingError, (changes) => commitChanges(get, publish, changes)),
  ...createAssistantActions(get, getEditingError, (changes) => commitChanges(get, publish, changes)),

  ensureDailyPlan: () => {
    if (getEditingError()) return;
    const state = get();
    const dailyPlans = ensureTodayPlans(state, new Date());
    if (dailyPlans !== state.dailyPlans) set(reconcileChange(state, { dailyPlans }));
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

  recalculateTodayPlan: (preserveActiveSession = false) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const state = get();
    if (state.activeSession && !preserveActiveSession) return { ok: false, error: "Пересчитайте план после завершения занятия." };
    set(reconcileChange(state, { dailyPlans: replaceDailyPlan(state.dailyPlans, buildDailyPlan(state, new Date())) }));
    return { ok: true };
  },

  updatePlannedTask: (date, id, action, durationSeconds) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const now = new Date();
    if (date !== getLocalDate(now)) return { ok: false, error: "Редактировать можно только план на сегодня." };
    const state = get();
    const plan = state.dailyPlans.find((item) => item.date === date);
    const task = plan?.tasks.find((item) => item.id === id);
    if (!plan || !task) return { ok: false, error: "Задание не найдено в текущем плане." };
    if (state.activeSession?.plannedTaskId === id && state.activeSession.plannedDate === date) {
      return { ok: false, error: activeSessionError };
    }
    const completing = action === "complete_lesson" || action === "complete_task";
    if (completing && task.status === "completed") return { ok: true };
    if (task.status !== "pending") return { ok: false, error: "Задание уже обработано." };
    if (completing) {
      if (durationSeconds === undefined || task.type === "review") {
        return { ok: false, error: "Укажите фактическую длительность и результат занятия." };
      }
      return state.createManualSession({
        id: crypto.randomUUID(), type: "study", studyDate: date, lessonId: task.lessonId, plannedTaskId: id,
        durationSeconds, result: action === "complete_lesson" ? "lesson_completed" : "studied",
      });
    }
    const lesson = getPendingLesson(task, state, getReviewContext(state, date));
    const updatedAt = planUpdateTimestamp(plan, now);
    const status = lesson ? action : "cancelled";
    const updatedTask: PlannedTask = { ...task, status, completedAt: null };
    const next = { ...plan, updatedAt, tasks: plan.tasks.map((item) => item.id === id ? updatedTask : item) };
    const dailyPlans = replaceDailyPlan(state.dailyPlans, next);
    set(reconcileChange(state, { dailyPlans }, now));
    return lesson ? { ok: true } : { ok: false, error: "Урок больше не доступен. Задание отменено." };
  },

  replaceEducationData: async (data) => {
    const { status, replacing } = useEducationSession.getState();
    if (replacing) return { ok: false, error: "Дождитесь завершения замены данных." };
    if (status !== "ready" && status !== "error") return { ok: false, error: "Хранилище пока недоступно." };
    if (status === "ready" && get().activeSession) return { ok: false, error: activeSessionError };

    const parsed = educationDataSchema.safeParse(data);
    if (!parsed.success) {
      return { ok: false, error: describeDataError(parsed.error, "Некорректные учебные данные.") };
    }

    useEducationSession.setState({ replacing: true });
    try {
      const active = parsed.data.activeSession;
      const imported = { ...parsed.data, activeSession: active && pauseImportedSession(active, active.updatedAt) };
      const now = new Date();
      const restored = { ...imported, dailyPlans: ensureTodayPlans(imported, now) };
      const snapshot = { ...restored, assistantExchanges: reconcileExchanges(restored, now) };
      await indexedDbStorage.setItem(educationStorageKey, { state: snapshot, version: educationSchemaVersion });
      // Publish the committed snapshot without a second write through persist.
      publish(snapshot);
      discardMaterialDrafts();
      useEducationSession.setState({ status: "ready", message: "" });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: describeDataError(error, "Не удалось заменить учебные данные.") };
    } finally {
      useEducationSession.setState({ replacing: false });
    }
  },

  importCurriculum: async (document, options, preview) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };

    useEducationSession.setState({ replacing: true });
    try {
      const current = selectEducationData(get());
      const { materials, added } = prepareImport(document, current, options, preview);
      const snapshot = { ...current, ...materials };
      await indexedDbStorage.setItem(educationStorageKey, { state: snapshot, version: educationSchemaVersion });
      publish(materials);
      return {
        ok: true,
        counts: {
          subjects: added.subjects.length, courses: added.courses.length,
          modules: added.modules.length, lessons: added.lessons.length,
        },
        completedLessonIds: added.lessons.filter(({ status }) => status === "completed").map(({ id }) => id),
      };
    } catch (error) {
      return { ok: false, error: describeDataError(error, "Не удалось импортировать учебные программы.") };
    } finally {
      useEducationSession.setState({ replacing: false });
    }
  },

  scheduleCompletedLessons: async (lessonIds) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const current = selectEducationData(get());
    const requested = new Set(lessonIds);
    const scheduled = new Set(current.reviewSchedules.map(({ lessonId }) => lessonId));
    const date = getLocalDate(new Date());
    const additions = current.lessons.filter(({ id, status }) =>
      requested.has(id) && !scheduled.has(id) && id !== current.activeSession?.lessonId &&
      status === "completed").map(({ id }) => nextReviewSchedule(id, date));
    if (!additions.length) return { ok: true };

    const reviewSchedules = [...current.reviewSchedules, ...additions];
    useEducationSession.setState({ replacing: true });
    try {
      const changes = reconcileChange(current, { reviewSchedules });
      await indexedDbStorage.setItem(educationStorageKey, {
        state: { ...current, ...changes }, version: educationSchemaVersion,
      });
      publish(changes);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: describeDataError(error, "Не удалось назначить повторения.") };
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
    if (get().activeSession?.subjectId === id) return { ok: false, error: activeSessionError };
    const { subjects, courses } = get();
    const subject = subjects.find((item) => item.id === id);
    if (!subject) return { ok: false, error: "Направление не найдено" };
    const error = getSubjectDeletionError(subject, courses);
    if (error) return { ok: false, error };

    const { teachingInstructions } = get();
    set({
      subjects: subjects.filter((item) => item.id !== id),
      teachingInstructions: { ...teachingInstructions, subjects: teachingInstructions.subjects.filter((item) => item.id !== id) },
    });
    return { ok: true };
  },

  toggleSubjectActive: (id) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    if (get().activeSession?.subjectId === id) return { ok: false, error: activeSessionError };
    const { subjects } = get();
    if (!subjects.some((subject) => subject.id === id)) return { ok: false, error: "Направление не найдено" };

    const state = get();
    const now = new Date();
    set(reconcileChange(state, applyMaterialsChange(state, {
      subjects: subjects.map((subject) => subject.id === id
        ? { ...subject, isActive: !subject.isActive }
        : subject),
    }, now), now));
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
    if (get().activeSession?.courseId === id) return { ok: false, error: activeSessionError };
    const { courses, modules } = get();
    const course = courses.find((item) => item.id === id);
    if (!course) return { ok: false, error: "Учебная программа не найдена" };
    const error = getCourseDeletionError(course, modules);
    if (error) return { ok: false, error };

    const { teachingInstructions } = get();
    set({
      courses: courses.filter((item) => item.id !== id),
      teachingInstructions: { ...teachingInstructions, courses: teachingInstructions.courses.filter((item) => item.id !== id) },
    });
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
    if (get().activeSession?.moduleId === id) return { ok: false, error: activeSessionError };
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
      ...(status === "completed" && { reviewSchedules: [...get().reviewSchedules, nextReviewSchedule(id, getLocalDate(new Date()))] }),
    });
    return { ok: true };
  },

  updateLesson: (id, values) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    const state = get();
    const { lessons } = state;
    const current = lessons.find((lesson) => lesson.id === id);
    if (!current) return { ok: false, error: "Урок не найден" };
    if (state.activeSession?.lessonId === id && values.status !== current.status) return { ok: false, error: activeSessionError };
    const error = getLessonValidationError(values);
    if (error) return { ok: false, error };

    const { title, description, estimatedMinutes, status } = values;
    const now = new Date();
    set(reconcileChange(state, applyMaterialsChange(state, {
      lessons: lessons.map((lesson) => lesson.id === id
        ? { ...lesson, title: title.trim(), description: description.trim(), estimatedMinutes, status }
        : lesson),
      reviewSchedules: getReviewScheduleChanges(state, current, status, getLocalDate(now)),
    }, now), now));
    return { ok: true };
  },

  deleteLesson: (id, confirmMaterials) => {
    const editingError = getEditingError();
    if (editingError) return { ok: false, error: editingError };
    if (get().activeSession?.lessonId === id) return { ok: false, error: activeSessionError };
    const { lessons, lessonContents, lessonNotes, learningResources } = get();
    const lesson = lessons.find((item) => item.id === id);
    if (!lesson) return { ok: false, error: "Урок не найден" };
    if (!confirmMaterials && (lessonContents.some((item) => item.lessonId === id)
      || lessonNotes.some((item) => item.lessonId === id)
      || learningResources.some((item) => item.lessonId === id)
      || Object.hasOwn(useMaterialDrafts.getState().drafts, id))) {
      return { ok: false, error: "Подтвердите удаление конспекта, учебных материалов и ресурсов урока." };
    }

    const remaining = removeOrderedItem(lessons, (item) => item.moduleId === lesson.moduleId, id);
    const state = get();
    const now = new Date();
    set(reconcileChange(state, { ...applyMaterialsChange(state, {
      lessons: remaining, reviewSchedules: state.reviewSchedules.filter(({ lessonId }) => lessonId !== id),
    }, now),
      lessonContents: lessonContents.filter(({ lessonId }) => lessonId !== id),
      lessonNotes: lessonNotes.filter(({ lessonId }) => lessonId !== id),
      learningResources: learningResources.filter(({ lessonId }) => lessonId !== id),
    }, now));
    discardMaterialDrafts(id);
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
    if (get().activeSession?.lessonId === id) return { ok: false, error: activeSessionError };

    const now = new Date();
    const state = get();
    set(reconcileChange(state, applyMaterialsChange(state, {
      lessons: lessons.map((item) => item.id === id ? { ...item, status } : item),
      reviewSchedules: getReviewScheduleChanges(state, lesson, status, getLocalDate(now)),
    }, now), now));
    return { ok: true };
  },
}), {
  name: educationStorageKey,
  version: educationSchemaVersion,
  storage: indexedDbStorage,
  partialize: selectEducationData,
  skipHydration: true,
  migrate: migrateEducationData,
  merge: (persisted, current) => {
    if (persisted === undefined) return current;
    const data = educationDataSchema.parse(persisted);
    const now = new Date();
    const activeSession = data.activeSession && flagRestoredSession(data.activeSession, now.getTime());
    const restored = { ...data, activeSession };
    return { ...current, ...restored, assistantExchanges: reconcileExchanges(restored, now) };
  },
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
