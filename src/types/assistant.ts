import type { z } from "zod";
import type {
  assistantExchangeSchema, resultOptionsSchema, sessionReflectionSchema, sessionResultSchema,
  teachingInstructionsSchema, teachingModeSchema,
} from "../schemas/assistantSchemas";

export type TeachingMode = z.infer<typeof teachingModeSchema>;
export type TeachingInstructions = z.infer<typeof teachingInstructionsSchema>;
export type AssistantExchange = z.infer<typeof assistantExchangeSchema>;
export type SessionResult = z.infer<typeof sessionResultSchema>;
export type SessionResultImportOptions = z.infer<typeof resultOptionsSchema>;
export type SessionReflection = z.infer<typeof sessionReflectionSchema>;
export type InstructionScope = { type: "global" } | { type: "subject" | "course"; id: string };

export interface ContextOptions {
  topics: boolean;
  materials: boolean;
  note: boolean;
  history: boolean;
  mistakes: boolean;
  nextSteps: boolean;
  reviews: boolean;
}

export interface LessonContext {
  subject: string;
  course: { title: string; description?: string };
  module: string;
  lesson: { title: string; description?: string; status: string };
  mode: TeachingMode;
  availableMinutes: number;
  relatedTopics?: string[];
  prerequisites?: string[];
  materials?: { theory: string; practice: string; review: string };
  note?: string;
  recentSessions?: { date: string; result: string; summary?: string; coveredTopics?: string[]; difficulty?: number }[];
  mistakes?: string[];
  nextSteps?: string[];
  reviewGrades?: { date: string; grade: string }[];
}
