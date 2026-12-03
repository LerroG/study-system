import { describeDataError } from "../schemas/educationSchemas";
import {
  learningResourceSchema, lessonContentSchema, lessonNoteSchema,
} from "../schemas/lessonMaterialSchemas";
import type { LessonMaterials, MarkdownSection, ResourceInput } from "../schemas/lessonMaterialSchemas";
import type { EducationData } from "../types";

type MaterialResult = { ok: true } | { ok: false; error: string };

export function createMaterialActions(
  get: () => EducationData,
  getEditingError: () => string | undefined,
  commit: (changes: Partial<LessonMaterials>) => Promise<void>,
) {
  async function edit(lessonId: string, change: (now: string) => Partial<LessonMaterials>): Promise<MaterialResult> {
    const error = getEditingError();
    if (error) return { ok: false, error };
    if (!get().lessons.some(({ id }) => id === lessonId)) return { ok: false, error: "Урок не найден." };
    try {
      await commit(change(new Date().toISOString()));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: describeDataError(error, "Не удалось сохранить материал.") };
    }
  }

  return {
    saveLessonMarkdown: (lessonId: string, section: MarkdownSection, value: string) => edit(lessonId, (now) => {
      if (section === "note") {
        const { lessonNotes } = get();
        const previous = lessonNotes.find((note) => note.lessonId === lessonId);
        const next = lessonNoteSchema.parse({ lessonId, content: value, createdAt: previous?.createdAt ?? now, updatedAt: now });
        return { lessonNotes: [...lessonNotes.filter((note) => note.lessonId !== lessonId), ...(value.trim() ? [next] : [])] };
      }
      const { lessonContents } = get();
      const previous = lessonContents.find((content) => content.lessonId === lessonId);
      const next = lessonContentSchema.parse({
        theory: "", practice: "", review: "", ...previous,
        lessonId, [section]: value, createdAt: previous?.createdAt ?? now, updatedAt: now,
      });
      const hasContent = [next.theory, next.practice, next.review].some((text) => text.trim());
      return {
        lessonContents: [...lessonContents.filter((content) => content.lessonId !== lessonId), ...(hasContent ? [next] : [])],
      };
    }),
    saveLearningResource: (lessonId: string, input: ResourceInput, resourceId?: string) => edit(lessonId, (now) => {
      const { learningResources } = get();
      const previous = learningResources.find(({ id, lessonId: owner }) => id === resourceId && owner === lessonId);
      if (resourceId !== undefined && !previous) throw new Error("Ресурс не найден.");
      const resource = learningResourceSchema.parse({
        ...input, id: previous?.id ?? crypto.randomUUID(), lessonId, createdAt: previous?.createdAt ?? now,
      });
      return { learningResources: previous
        ? learningResources.map((item) => item.id === resourceId ? resource : item)
        : [...learningResources, resource] };
    }),
    deleteLearningResource: (lessonId: string, resourceId: string) => edit(lessonId, () => {
      const { learningResources } = get();
      if (!learningResources.some(({ id, lessonId: owner }) => id === resourceId && owner === lessonId)) {
        throw new Error("Ресурс не найден.");
      }
      return { learningResources: learningResources.filter(({ id }) => id !== resourceId) };
    }),
  };
}
