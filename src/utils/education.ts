import type { Course, Lesson, Module, Priority, Subject } from "../types";

export const subjectPriorityLabels: Record<Priority, string> = {
  low: "Низкий",
  medium: "Средний",
  high: "Высокий",
};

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

  const completedCount = lessons.filter((lesson) => lesson.status === "completed").length;
  return (completedCount * 100) / lessons.length;
}

export function getSubjectEstimatedMinutes(lessons: readonly Lesson[]): number {
  return lessons.reduce((total, lesson) => total + lesson.estimatedMinutes, 0);
}
