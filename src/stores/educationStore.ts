import { create } from "zustand";
import { courses, lessons, modules, subjects } from "../data/mockData";
import type { Course, CourseFormData, Lesson, LessonFormData, LessonStatus, Module, Subject, SubjectFormData } from "../types";
import { lessonStatusLabels } from "../utils/education";
import { appendOrderedItem, moveOrderedItem, removeOrderedItem } from "../utils/order";
import type { MoveDirection } from "../utils/order";

interface EducationState {
  subjects: Subject[];
  courses: Course[];
  modules: Module[];
  lessons: Lesson[];
}

type EducationResult = { ok: true } | { ok: false; error: string };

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

export const useEducationStore = create<EducationState & EducationActions>()((set, get) => ({
  subjects,
  courses,
  modules,
  lessons,

  createSubject: ({ title, description, priority }) => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return { ok: false, error: "Введите название направления" };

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
    const { subjects } = get();
    if (!subjects.some((subject) => subject.id === id)) return { ok: false, error: "Направление не найдено" };
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return { ok: false, error: "Введите название направления" };

    set({
      subjects: subjects.map((subject) => subject.id === id
        ? { ...subject, title: trimmedTitle, description: description.trim(), priority }
        : subject),
    });
    return { ok: true };
  },

  deleteSubject: (id) => {
    const { subjects, courses } = get();
    const subject = subjects.find((item) => item.id === id);
    if (!subject) return { ok: false, error: "Направление не найдено" };
    const error = getSubjectDeletionError(subject, courses);
    if (error) return { ok: false, error };

    set({ subjects: subjects.filter((item) => item.id !== id) });
    return { ok: true };
  },

  toggleSubjectActive: (id) => {
    const { subjects } = get();
    if (!subjects.some((subject) => subject.id === id)) return { ok: false, error: "Направление не найдено" };

    set({
      subjects: subjects.map((subject) => subject.id === id
        ? { ...subject, isActive: !subject.isActive }
        : subject),
    });
    return { ok: true };
  },

  createCourse: (subjectId, { title, description }) => {
    const { subjects, courses } = get();
    if (!subjects.some((subject) => subject.id === subjectId)) return { ok: false, error: "Направление не найдено" };
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return { ok: false, error: "Введите название" };

    const course: Course = { id: crypto.randomUUID(), subjectId, title: trimmedTitle, description: description.trim() };
    set({ courses: [...courses, course] });
    return { ok: true };
  },

  updateCourse: (id, { title, description }) => {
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
    const { courses, modules } = get();
    const course = courses.find((item) => item.id === id);
    if (!course) return { ok: false, error: "Учебная программа не найдена" };
    const error = getCourseDeletionError(course, modules);
    if (error) return { ok: false, error };

    set({ courses: courses.filter((item) => item.id !== id) });
    return { ok: true };
  },

  createModule: (courseId, title) => {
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
    const { modules } = get();
    if (!modules.some((module) => module.id === id)) return { ok: false, error: "Блок не найден" };
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return { ok: false, error: "Введите название" };

    set({ modules: modules.map((module) => module.id === id ? { ...module, title: trimmedTitle } : module) });
    return { ok: true };
  },

  deleteModule: (id) => {
    const { modules, lessons } = get();
    const module = modules.find((item) => item.id === id);
    if (!module) return { ok: false, error: "Блок не найден" };
    const error = getModuleDeletionError(module, lessons);
    if (error) return { ok: false, error };

    set({ modules: removeOrderedItem(modules, (item) => item.courseId === module.courseId, id) });
    return { ok: true };
  },

  moveModule: (id, direction) => {
    const { modules } = get();
    const module = modules.find((item) => item.id === id);
    if (!module) return { ok: false, error: "Блок не найден" };
    const reordered = moveOrderedItem(modules, (item) => item.courseId === module.courseId, id, direction);
    if (reordered === modules) return { ok: false, error: "Блок нельзя переместить в выбранном направлении" };

    set({ modules: reordered });
    return { ok: true };
  },

  createLesson: (moduleId, values) => {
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
    const { lessons } = get();
    if (!lessons.some((lesson) => lesson.id === id)) return { ok: false, error: "Урок не найден" };
    const error = getLessonValidationError(values);
    if (error) return { ok: false, error };

    const { title, description, estimatedMinutes, status } = values;
    set({
      lessons: lessons.map((lesson) => lesson.id === id
        ? { ...lesson, title: title.trim(), description: description.trim(), estimatedMinutes, status }
        : lesson),
    });
    return { ok: true };
  },

  deleteLesson: (id) => {
    const { lessons } = get();
    const lesson = lessons.find((item) => item.id === id);
    if (!lesson) return { ok: false, error: "Урок не найден" };

    set({ lessons: removeOrderedItem(lessons, (item) => item.moduleId === lesson.moduleId, id) });
    return { ok: true };
  },

  moveLesson: (id, direction) => {
    const { lessons } = get();
    const lesson = lessons.find((item) => item.id === id);
    if (!lesson) return { ok: false, error: "Урок не найден" };
    const reordered = moveOrderedItem(lessons, (item) => item.moduleId === lesson.moduleId, id, direction);
    if (reordered === lessons) return { ok: false, error: "Урок нельзя переместить в выбранном направлении" };

    set({ lessons: reordered });
    return { ok: true };
  },

  updateLessonStatus: (id, status) => {
    const { lessons } = get();
    const lesson = lessons.find((item) => item.id === id);
    if (!lesson) return { ok: false, error: "Урок не найден" };
    if (!Object.hasOwn(lessonStatusLabels, status)) return { ok: false, error: "Выберите статус урока" };
    if (lesson.status === status) return { ok: true };

    set({ lessons: lessons.map((item) => item.id === id ? { ...item, status } : item) });
    return { ok: true };
  },
}));
