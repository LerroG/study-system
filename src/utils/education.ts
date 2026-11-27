import type { Course, CourseStatistics, Lesson, LessonStatistics, LessonStatus, Module, Priority, Subject, SubjectStatistics } from "../types";

export const subjectPriorityLabels: Record<Priority, string> = {
  low: "Низкий",
  medium: "Средний",
  high: "Высокий",
};

export const lessonStatusLabels: Record<LessonStatus, string> = {
  not_started: "Не начат",
  in_progress: "В процессе",
  completed: "Завершён",
};

const progressFormatter = new Intl.NumberFormat("ru", { maximumFractionDigits: 1 });

export function formatProgress(progress: number): string {
  return `${progressFormatter.format(progress)}%`;
}

export function getSubjectCourses(subjectId: Subject["id"], courses: readonly Course[]): Course[] {
  return courses.filter((course) => course.subjectId === subjectId);
}

export function getSubjectModules(courses: readonly Course[], modules: readonly Module[]): Module[] {
  const courseIds = new Set(courses.map((course) => course.id));
  return modules.filter((module) => courseIds.has(module.courseId));
}

export function getSubjectLessons(modules: readonly Module[], lessons: readonly Lesson[]): Lesson[] {
  const moduleIds = new Set(modules.map((module) => module.id));
  return lessons.filter((lesson) => moduleIds.has(lesson.moduleId));
}

export function getSubjectProgress(lessons: readonly Lesson[]): number {
  if (lessons.length === 0) return 0;

  return (getCompletedLessonCount(lessons) * 100) / lessons.length;
}

export function getSubjectEstimatedMinutes(lessons: readonly Lesson[]): number {
  return lessons.reduce((total, lesson) => total + lesson.estimatedMinutes, 0);
}

export function getCompletedLessonCount(lessons: readonly Lesson[]): number {
  return lessons.filter((lesson) => lesson.status === "completed").length;
}

export function getLessonStatistics(lessons: readonly Lesson[]): LessonStatistics {
  return {
    lessonCount: lessons.length,
    completedLessonCount: getCompletedLessonCount(lessons),
    progress: getSubjectProgress(lessons),
    estimatedMinutes: getSubjectEstimatedMinutes(lessons),
  };
}

export function getCourseStatistics(modules: readonly Module[], lessons: readonly Lesson[]): CourseStatistics {
  return {
    moduleCount: modules.length,
    ...getLessonStatistics(getSubjectLessons(modules, lessons)),
  };
}

export function getSubjectStatistics(
  subjectCourses: readonly Course[],
  modules: readonly Module[],
  lessons: readonly Lesson[],
): SubjectStatistics {
  const subjectModules = getSubjectModules(subjectCourses, modules);
  return {
    courseCount: subjectCourses.length,
    ...getCourseStatistics(subjectModules, lessons),
  };
}
