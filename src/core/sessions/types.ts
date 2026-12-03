import type { SessionReflection } from "../../types/assistant";

export type StudySessionType = "study" | "review";
export type StudySessionStatus = "running" | "paused" | "finishing";
export type StudySessionSource = "timer" | "manual";
export type ReviewGrade = "again" | "hard" | "good" | "easy";
export type StudySessionResult = "studied" | "lesson_completed" | "interrupted" | ReviewGrade;

export interface StudyTimeSegment {
  startedAt: number;
  endedAt: number | null;
}

export interface SessionTarget {
  subjectId: string;
  courseId: string;
  moduleId: string;
  lessonId: string;
  subjectTitle: string;
  courseTitle: string;
  moduleTitle: string;
  lessonTitle: string;
  type: StudySessionType;
  plannedTaskId?: string;
  plannedDate?: string;
  plannedMinutes?: number;
}

export interface ActiveSession extends SessionTarget {
  id: string;
  status: StudySessionStatus;
  startedAt: number;
  updatedAt: number;
  timeZone: string;
  segments: StudyTimeSegment[];
  notes: string;
  needsTimeReview: boolean;
}

export interface StudySession extends SessionTarget, SessionReflection {
  id: string;
  source: StudySessionSource;
  studyDate: string;
  startedAt: number | null;
  endedAt: number | null;
  timeZone: string | null;
  segments: StudyTimeSegment[];
  durationSeconds: number;
  result: StudySessionResult;
  difficulty?: number;
  notes?: string;
  reviewRecordId?: string;
  createdAt: number;
}

export interface SessionOutcome extends SessionReflection {
  durationSeconds: number;
  result: StudySessionResult;
  difficulty?: number;
  notes?: string;
}

export interface ReviewRecord {
  id: string;
  lessonId: string;
  sessionId: string;
  date: string;
  grade: ReviewGrade;
}

export interface ReviewSchedule {
  lessonId: string;
  dueDate: string;
  intervalDays: number;
}
