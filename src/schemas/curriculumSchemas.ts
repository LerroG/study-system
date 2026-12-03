import { z } from "zod";
import { lessonStatusSchema, prioritySchema } from "./educationSchemas";
import { lessonContentFields, resourceInputSchema } from "./lessonMaterialSchemas";

export const curriculumFormat = "study-system-curriculum";
export const curriculumVersion = 2;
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
  content: z.strictObject(lessonContentFields).partial().optional(),
  resources: z.array(resourceInputSchema).optional(),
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
  schemaVersion: z.union([z.literal(1), z.literal(curriculumVersion)]),
  subjects: z.array(curriculumSubjectSchema),
}).superRefine(({ schemaVersion, subjects }, context) => {
  if (schemaVersion !== 1) return;
  subjects.forEach((subject, si) => subject.courses.forEach((course, ci) =>
    course.modules.forEach((module, mi) => module.lessons.forEach((lesson, li) => {
      for (const field of ["content", "resources"] as const) {
        if (lesson[field] !== undefined) context.addIssue({
          code: "custom", path: ["subjects", si, "courses", ci, "modules", mi, "lessons", li, field],
          message: "Учебные материалы поддерживаются с версии 2.",
        });
      }
    })),
  ));
});
