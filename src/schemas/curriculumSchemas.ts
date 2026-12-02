import { z } from "zod";
import { lessonStatusSchema, prioritySchema } from "./educationSchemas";

export const curriculumFormat = "study-system-curriculum";
export const curriculumVersion = 1;
export const curriculumMaxBytes = 2 * 1024 * 1024;
export const curriculumMaxEntities = 20_000;
export const defaultCurriculumPriority = "medium";
export const defaultCurriculumStatus = "not_started";

const title = z.string().refine((value) => value.trim().length > 0, "Введите непустое название.");
const description = z.string().optional();

const curriculumLessonSchema = z.strictObject({
  title,
  description,
  estimatedMinutes: z.number().int().positive("Укажите целое число минут больше нуля."),
  status: lessonStatusSchema.optional(),
});
const curriculumModuleSchema = z.strictObject({
  title,
  lessons: z.array(curriculumLessonSchema),
});
const curriculumCourseSchema = z.strictObject({
  title,
  description,
  modules: z.array(curriculumModuleSchema),
});
const curriculumSubjectSchema = z.strictObject({
  title,
  description,
  priority: prioritySchema.optional(),
  courses: z.array(curriculumCourseSchema),
});

export const curriculumSchema = z.strictObject({
  format: z.literal(curriculumFormat),
  schemaVersion: z.literal(curriculumVersion),
  subjects: z.array(curriculumSubjectSchema),
});
