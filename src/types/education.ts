import type { Course, Lesson, Subject } from "../schemas/educationSchemas";

export type { Course, EducationData, EducationMaterials, Lesson, LessonStatus, Module, Priority, Subject } from "../schemas/educationSchemas";

export type CourseFormData = Pick<Course, "title"> & { description: string };

export type SubjectFormData = CourseFormData & Pick<Subject, "priority">;

export type LessonFormData = CourseFormData & Pick<Lesson, "estimatedMinutes" | "status">;

export interface LessonStatistics {
  lessonCount: number;
  completedLessonCount: number;
  progress: number;
  estimatedMinutes: number;
}

export interface CourseStatistics extends LessonStatistics {
  moduleCount: number;
}

export interface SubjectStatistics extends CourseStatistics {
  courseCount: number;
}
