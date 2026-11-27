export type Priority = "low" | "medium" | "high";

export type LessonStatus = "not_started" | "in_progress" | "completed";

export interface Subject {
  id: string;
  title: string;
  description?: string;
  priority: Priority;
  isActive: boolean;
}

export interface SubjectFormData {
  title: string;
  description: string;
  priority: Priority;
}

export interface Course {
  id: string;
  subjectId: string;
  title: string;
  description?: string;
}

export interface Module {
  id: string;
  courseId: string;
  title: string;
  order: number;
}

export interface Lesson {
  id: string;
  moduleId: string;
  title: string;
  description?: string;
  order: number;
  estimatedMinutes: number;
  status: LessonStatus;
}

export interface CourseFormData {
  title: string;
  description: string;
}

export interface LessonFormData extends CourseFormData {
  estimatedMinutes: number;
  status: LessonStatus;
}

export interface EducationData {
  subjects: Subject[];
  courses: Course[];
  modules: Module[];
  lessons: Lesson[];
}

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
