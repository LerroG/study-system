import { z } from "zod";
import { plannerDataFields } from "./plannerSchemas";

const nonBlankString = z.string().refine((value) => value.trim().length > 0, "Значение не должно быть пустым");
const orderSchema = z.number().int().nonnegative();

export const prioritySchema = z.enum(["low", "medium", "high"]);
export const lessonStatusSchema = z.enum(["not_started", "in_progress", "completed"]);

export const subjectSchema = z.strictObject({
  id: nonBlankString,
  title: nonBlankString,
  description: z.string().optional(),
  priority: prioritySchema,
  isActive: z.boolean(),
});

export const courseSchema = z.strictObject({
  id: nonBlankString,
  subjectId: nonBlankString,
  title: nonBlankString,
  description: z.string().optional(),
});

export const moduleSchema = z.strictObject({
  id: nonBlankString,
  courseId: nonBlankString,
  title: nonBlankString,
  order: orderSchema,
});

export const lessonSchema = z.strictObject({
  id: nonBlankString,
  moduleId: nonBlankString,
  title: nonBlankString,
  description: z.string().optional(),
  order: orderSchema,
  estimatedMinutes: z.number().int().positive(),
  status: lessonStatusSchema,
});

type EntityGroup = "subjects" | "courses" | "modules" | "lessons";

function getUniqueIds(items: { id: string }[], group: EntityGroup, context: z.RefinementCtx) {
  const ids = new Set<string>();
  items.forEach(({ id }, index) => {
    if (ids.has(id)) {
      context.addIssue({ code: "custom", path: [group, index, "id"], message: "Идентификатор повторяется" });
    }
    ids.add(id);
  });
  return ids;
}

function checkOrderedChildren<K extends "courseId" | "moduleId">(
  items: (Record<K, string> & { order: number })[],
  group: "modules" | "lessons",
  parentKey: K,
  parentIds: Set<string>,
  context: z.RefinementCtx,
) {
  const siblings = new Map<string, { index: number; order: number }[]>();
  items.forEach((item, index) => {
    const parentId = item[parentKey];
    if (!parentIds.has(parentId)) {
      context.addIssue({ code: "custom", path: [group, index, parentKey], message: "Родительская запись не найдена" });
      return;
    }
    const ordered = siblings.get(parentId) ?? [];
    ordered.push({ order: item.order, index });
    siblings.set(parentId, ordered);
  });

  for (const groupItems of siblings.values()) {
    groupItems.sort((first, second) => first.order - second.order);
    groupItems.forEach(({ order, index }, expectedOrder) => {
      if (order !== expectedOrder) {
        context.addIssue({
          code: "custom",
          path: [group, index, "order"],
          message: "Порядок должен начинаться с нуля и идти без пропусков и повторов",
        });
      }
    });
  }
}

const educationMaterials = {
  subjects: z.array(subjectSchema),
  courses: z.array(courseSchema),
  modules: z.array(moduleSchema),
  lessons: z.array(lessonSchema),
};

function checkEducationMaterials({ subjects, courses, modules, lessons }: EducationMaterials, context: z.RefinementCtx) {
  const subjectIds = getUniqueIds(subjects, "subjects", context);
  const courseIds = getUniqueIds(courses, "courses", context);
  const moduleIds = getUniqueIds(modules, "modules", context);
  getUniqueIds(lessons, "lessons", context);

  courses.forEach(({ subjectId }, index) => {
    if (!subjectIds.has(subjectId)) {
      context.addIssue({ code: "custom", path: ["courses", index, "subjectId"], message: "Направление не найдено" });
    }
  });
  checkOrderedChildren(modules, "modules", "courseId", courseIds, context);
  checkOrderedChildren(lessons, "lessons", "moduleId", moduleIds, context);
}

export const educationMaterialsSchema = z.strictObject(educationMaterials).superRefine(checkEducationMaterials);
export const educationDataSchema = z.strictObject({ ...educationMaterials, ...plannerDataFields })
  .superRefine(checkEducationMaterials);

export type Priority = z.infer<typeof prioritySchema>;
export type LessonStatus = z.infer<typeof lessonStatusSchema>;
export type Subject = z.infer<typeof subjectSchema>;
export type Course = z.infer<typeof courseSchema>;
export type Module = z.infer<typeof moduleSchema>;
export type Lesson = z.infer<typeof lessonSchema>;
export type EducationMaterials = z.infer<typeof educationMaterialsSchema>;
export type EducationData = z.infer<typeof educationDataSchema>;

export function describeDataError(error: unknown, fallback: string): string {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    const field = issue.path.length ? ` Поле ${issue.path.join(".")}.` : "";
    return `${fallback}${field} ${issue.code === "custom" ? issue.message : "Неверный тип или значение."}`;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}
