import { create } from "zustand";
import type { MarkdownSection } from "../schemas/lessonMaterialSchemas";

type Drafts = Record<string, Partial<Record<MarkdownSection, string>>>;

export const useMaterialDrafts = create<{ drafts: Drafts }>()(() => ({ drafts: {} }));

export function updateMaterialDraft(lessonId: string, section: MarkdownSection, value?: string) {
  useMaterialDrafts.setState(({ drafts }) => {
    const lesson = { ...drafts[lessonId], [section]: value };
    const next = { ...drafts };
    if (Object.values(lesson).some((draft) => draft !== undefined)) next[lessonId] = lesson;
    else delete next[lessonId];
    return { drafts: next };
  });
}

export function discardMaterialDrafts(lessonId?: string) {
  useMaterialDrafts.setState(({ drafts }) => ({
    drafts: lessonId === undefined ? {} : Object.fromEntries(Object.entries(drafts).filter(([id]) => id !== lessonId)),
  }));
}
