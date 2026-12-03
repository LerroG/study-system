import { z } from "zod";

export const markdownMaxLength = 100_000;
const markdown = z.string().max(markdownMaxLength);

export function safeWebUrl(value: string): string | undefined {
  // URL silently drops some control characters. Reject them before parsing.
  // oxlint-disable-next-line no-control-regex
  if (!/^https?:\/\/[^/?#]/i.test(value) || /[\s\\\u0000-\u001f\u007f]/u.test(value)) return;
  try {
    const url = new URL(value);
    if (url.hostname && !url.username && !url.password) return url.href;
  } catch {
    return;
  }
}

export const resourceTypeSchema = z.enum(["website", "book", "video", "documentation", "chat", "other"]);
export const resourceFields = {
  title: z.string().trim().min(1, "Введите название ресурса."),
  url: z.string().trim().refine((value) => safeWebUrl(value) !== undefined, "Введите корректную ссылку HTTP или HTTPS."),
  type: resourceTypeSchema,
  description: z.string().optional(),
};
export const resourceInputSchema = z.strictObject(resourceFields);

export const lessonContentFields = { theory: markdown, practice: markdown, review: markdown };
const lessonId = z.string().min(1);
const createdAt = z.iso.datetime({ offset: true });
const timestamps = { createdAt, updatedAt: createdAt };

export const lessonContentSchema = z.strictObject({ lessonId, ...lessonContentFields, ...timestamps });
export const lessonNoteSchema = z.strictObject({ lessonId, content: markdown, ...timestamps });
export const learningResourceSchema = z.strictObject({ id: z.string().min(1), lessonId, ...resourceFields, createdAt });

export const lessonMaterialFields = {
  lessonContents: z.array(lessonContentSchema),
  lessonNotes: z.array(lessonNoteSchema),
  learningResources: z.array(learningResourceSchema),
};

export type LessonContent = z.infer<typeof lessonContentSchema>;
export type LessonNote = z.infer<typeof lessonNoteSchema>;
export type LearningResource = z.infer<typeof learningResourceSchema>;
export type ResourceInput = z.infer<typeof resourceInputSchema>;
export type LessonMaterials = { lessonContents: LessonContent[]; lessonNotes: LessonNote[]; learningResources: LearningResource[] };
export type ContentSection = keyof typeof lessonContentFields;
export type MarkdownSection = ContentSection | "note";

export function emptyLessonMaterials(): LessonMaterials {
  return { lessonContents: [], lessonNotes: [], learningResources: [] };
}

export function checkLessonMaterials(data: LessonMaterials & { lessons: { id: string }[] }, context: z.RefinementCtx) {
  const lessonIds = new Set(data.lessons.map(({ id }) => id));
  for (const group of ["lessonContents", "lessonNotes", "learningResources"] as const) {
    const keys = new Set<string>();
    data[group].forEach((item, index) => {
      const field = "id" in item ? "id" : "lessonId";
      const key = "id" in item ? item.id : item.lessonId;
      if (!lessonIds.has(item.lessonId)) {
        context.addIssue({ code: "custom", path: [group, index, "lessonId"], message: "Урок не найден." });
      }
      if (keys.has(key)) {
        context.addIssue({ code: "custom", path: [group, index, field], message: "Запись повторяется." });
      }
      keys.add(key);
    });
  }
}
