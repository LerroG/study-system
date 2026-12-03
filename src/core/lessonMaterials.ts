import { safeWebUrl } from "../schemas/lessonMaterialSchemas";
import type { LessonContent, MarkdownSection, ResourceInput } from "../schemas/lessonMaterialSchemas";
import type { resolveStudyLesson } from "./sessions/targets";

export const markdownSectionLabels: Record<MarkdownSection, string> = {
  theory: "Теория", practice: "Практика", note: "Конспект", review: "Повторение",
};

export const resourceTypeLabels: Record<ResourceInput["type"], string> = {
  website: "Сайт", book: "Книга", video: "Видео", documentation: "Документация", chat: "Личный чат", other: "Другое",
};

export function escapeMarkdown(value: string): string {
  return value.replace(/[&<>]/g, (symbol) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[symbol] ?? symbol)
    .replace(/[\\`*_{}[\]()#!|~.+-]/g, "\\$&");
}

export function markdownTitle(value: string): string {
  return escapeMarkdown(value.replace(/\s*[\r\n]+\s*/g, " "));
}

export function materialMarkdown(
  content: Partial<Pick<LessonContent, "theory" | "practice" | "review">> | undefined,
  resources: readonly ResourceInput[],
  depth: number,
): string {
  const heading = "#".repeat(depth);
  const sections = (["theory", "practice", "review"] as const)
    .filter((section) => content?.[section]?.trim())
    .map((section) => `${heading} ${markdownSectionLabels[section]}\n\n${content?.[section]}`);
  const links = resources.filter(({ type }) => type !== "chat").flatMap(({ title, url, description, type }) => {
    const link = safeWebUrl(url);
    if (!link) return [];
    return [`- [${markdownTitle(title)}](<${link}>) · ${resourceTypeLabels[type]}${description ? ` — ${markdownTitle(description)}` : ""}`];
  });
  if (links.length) sections.push(`${heading} Ресурсы\n\n${links.join("\n")}`);
  return sections.join("\n\n");
}

export function lessonMarkdownHeader({ course, module, lesson }: NonNullable<ReturnType<typeof resolveStudyLesson>>) {
  return [course.title, module.title, lesson.title]
    .map((title, index) => `${"#".repeat(index + 1)} ${markdownTitle(title)}`).join("\n\n");
}
