import { z } from "zod";
import { validSegments } from "../core/sessions";
import { isReviewGrade } from "../core/sessions/reviews";
import { sessionReflectionSchema } from "./assistantSchemas";

const id = z.string().refine((value) => value.trim().length > 0, "Значение не должно быть пустым.");
const date = z.iso.date();
const instant = z.number().int().min(0).max(253402300799999);
const duration = z.number().int().positive();
const timeZone = z.string().refine((zone) => {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}, { abort: true, message: "Неизвестный часовой пояс." });
export const reviewGradeSchema = z.enum(["again", "hard", "good", "easy"]);
export const sessionTypeSchema = z.enum(["study", "review"]);
const sessionResult = z.enum(["studied", "lesson_completed", "interrupted", ...reviewGradeSchema.options]);
const target = {
  subjectId: id, courseId: id, moduleId: id, lessonId: id,
  subjectTitle: id, courseTitle: id, moduleTitle: id, lessonTitle: id,
  type: sessionTypeSchema,
  plannedTaskId: id.optional(), plannedDate: date.optional(), plannedMinutes: duration.optional(),
};
const segment = z.strictObject({ startedAt: instant, endedAt: instant.nullable() });

function validTarget({ plannedTaskId, plannedDate, plannedMinutes }: {
  plannedTaskId?: string; plannedDate?: string; plannedMinutes?: number;
}) {
  return plannedTaskId ? !!plannedDate && plannedMinutes !== undefined : !plannedDate && plannedMinutes === undefined;
}

export const sessionOutcomeSchema = z.strictObject({
  durationSeconds: duration,
  result: sessionResult,
  difficulty: z.number().int().min(1).max(5).optional(),
  notes: z.string().optional(),
  ...sessionReflectionSchema.shape,
});

const activeSessionSchema = z.strictObject({
  ...target, id, status: z.enum(["running", "paused", "finishing"]),
  startedAt: instant, updatedAt: instant, timeZone, segments: z.array(segment),
  notes: z.string(), needsTimeReview: z.boolean(),
}).refine(validTarget, { message: "Неполная ссылка на запланированное задание." })
  .refine((session) => validSegments(session.segments, session.startedAt, session.updatedAt, session.status === "running"),
    { path: ["segments"], message: "Некорректные интервалы активной сессии." });

export const studySessionSchema = z.strictObject({
  ...target, ...sessionOutcomeSchema.shape, id, source: z.enum(["timer", "manual"]), studyDate: date,
  startedAt: instant.nullable(), endedAt: instant.nullable(), timeZone: timeZone.nullable(),
  segments: z.array(segment), reviewRecordId: id.optional(), createdAt: instant,
}).refine(validTarget, { message: "Неполная ссылка на запланированное задание." })
  .refine((session) => {
    if (session.source === "manual") {
      return session.startedAt === null && session.endedAt === null && session.timeZone === null && !session.segments.length;
    }
    return session.startedAt !== null && session.endedAt !== null && session.timeZone !== null && session.endedAt <= session.createdAt
      && validSegments(session.segments, session.startedAt, session.endedAt, false);
  }, { path: ["segments"], message: "Некорректные интервалы завершённой сессии." })
  .refine(({ type, result, reviewRecordId }) =>
    result === "interrupted" ? !reviewRecordId : type === "review" ? isReviewGrade(result) && !!reviewRecordId
      : !isReviewGrade(result) && !reviewRecordId, { path: ["result"], message: "Результат не соответствует виду занятия." });

export const sessionDataFields = {
  activeSession: activeSessionSchema.nullable(),
  studySessions: z.array(studySessionSchema),
  reviewRecords: z.array(z.strictObject({ id, lessonId: id, sessionId: id, date, grade: reviewGradeSchema })),
  reviewSchedules: z.array(z.strictObject({ lessonId: id, dueDate: date, intervalDays: z.number().int().min(1).max(365) })),
};
