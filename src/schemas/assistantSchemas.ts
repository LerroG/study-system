import { z } from "zod";
import { markdownMaxLength } from "./lessonMaterialSchemas";

export const assistantFormat = "study-system-session-result";
export const assistantVersion = 1;
export const assistantMaxBytes = 512 * 1024;
export const instructionMaxLength = 12_000;

export const teachingModeSchema = z.enum(["study", "continue", "review", "practice", "test"]);
export const lessonOutcomeSchema = z.enum(["in_progress", "completed", "interrupted"]);
const rating = z.enum(["again", "hard", "good", "easy"]);
const difficulty = z.number().int().min(1).max(5);
const id = z.string().min(1);
const requestId = z.uuid();
const summary = z.string().max(8000);
const items = z.array(z.string().trim().min(1).max(1000)).max(40);
const reflection = { summary, coveredTopics: items, mistakes: items, nextSteps: items };
export const sessionReflectionSchema = z.strictObject(reflection).partial();
const markdown = z.string().max(markdownMaxLength);
export const assistantMaterialSchema = z.strictObject({ theory: markdown, practice: markdown, review: markdown, note: markdown }).partial();
export const sessionResultSchema = z.strictObject({
  format: z.literal(assistantFormat),
  schemaVersion: z.literal(assistantVersion),
  requestId,
  result: z.strictObject({
    ...reflection,
    lessonOutcome: lessonOutcomeSchema,
    suggestedReviewRating: rating.optional(),
    suggestedDifficulty: difficulty.optional(),
    materials: assistantMaterialSchema.optional(),
  }),
});

const strategy = z.enum(["skip", "append", "replace"]);
const materialEdit = z.strictObject({ strategy, text: markdown, confirmReplacement: z.boolean() });
export const resultOptionsSchema = z.strictObject({
  lessonOutcome: lessonOutcomeSchema,
  reviewRating: rating.optional(),
  durationSeconds: z.number().int().positive(),
  studyDate: z.iso.date().optional(),
  difficulty: difficulty.optional(),
  reflection: sessionReflectionSchema,
  materials: z.strictObject({ theory: materialEdit, practice: materialEdit, review: materialEdit, note: materialEdit }).partial(),
  expectedMaterialRevision: z.string(),
  expectedSessionId: id.nullable(),
  confirmMaterialConflict: z.boolean(),
});

export const instructionTextSchema = z.string().max(instructionMaxLength);
const scopedInstruction = z.strictObject({ id, text: instructionTextSchema });
export const teachingInstructionsSchema = z.strictObject({
  global: instructionTextSchema,
  subjects: z.array(scopedInstruction),
  courses: z.array(scopedInstruction),
});
const scheduleStamp = z.strictObject({ dueDate: z.iso.date(), intervalDays: z.number().int().min(1).max(365) });
export const assistantExchangeSchema = z.strictObject({
  requestId, lessonId: id, subjectId: id, courseId: id, moduleId: id,
  plannedTaskId: id.optional(), plannedDate: z.iso.date().optional(),
  sessionId: id.optional(), previousSessionId: id.optional(),
  appliedSessionId: id.optional(), mode: teachingModeSchema,
  createdAt: z.iso.datetime({ offset: true }),
  lessonStatus: z.enum(["not_started", "in_progress", "completed"]),
  reviewSchedule: scheduleStamp.optional(),
  materialRevision: z.string(),
  status: z.enum(["prepared", "applied", "cancelled", "obsolete"]),
}).refine((exchange) => !!exchange.plannedTaskId === !!exchange.plannedDate,
  { path: ["plannedDate"], message: "Укажите дату связанного задания." })
  .refine((exchange) => (exchange.status === "applied") === !!exchange.appliedSessionId,
    { path: ["appliedSessionId"], message: "Применённая операция должна ссылаться на занятие." });

export const assistantDataFields = {
  teachingInstructions: teachingInstructionsSchema,
  assistantExchanges: z.array(assistantExchangeSchema),
};

export function emptyAssistantData() {
  return { teachingInstructions: { global: "", subjects: [], courses: [] }, assistantExchanges: [] };
}
