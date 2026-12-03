import type { MarkdownSection } from "../schemas/lessonMaterialSchemas";
import type { EducationData } from "../types";

export type KnowledgeType = "title" | "description" | MarkdownSection | "resource";
export type LessonTab = MarkdownSection | "resources" | "history";

export const resultTabs: Record<KnowledgeType, LessonTab> = {
  title: "theory", description: "theory", theory: "theory", practice: "practice",
  note: "note", review: "review", resource: "resources",
};

export function lessonPath(subjectId: string, courseId: string, lessonId: string, tab?: LessonTab): string {
  const [subject, course, lesson] = [subjectId, courseId, lessonId].map(encodeURIComponent);
  return `/subjects/${subject}/courses/${course}/lessons/${lesson}${tab ? `?tab=${tab}` : ""}`;
}

export function searchKnowledge(data: EducationData, filters: {
  query: string; matchCase?: boolean; subjectId?: string; courseId?: string; type?: KnowledgeType;
}) {
  const modules = new Map(data.modules.map((item) => [item.id, item]));
  const courses = new Map(data.courses.map((item) => [item.id, item]));
  const subjects = new Map(data.subjects.map((item) => [item.id, item]));
  const contents = new Map(data.lessonContents.map((item) => [item.lessonId, item]));
  const notes = new Map(data.lessonNotes.map((item) => [item.lessonId, item.content]));
  const resourceTitles = new Map<string, string[]>();
  for (const { lessonId, title } of data.learningResources) {
    const titles = resourceTitles.get(lessonId) ?? [];
    titles.push(title);
    resourceTitles.set(lessonId, titles);
  }
  const normalize = (text: string) => filters.matchCase === false ? text.toLowerCase() : text;
  const query = normalize(filters.query.trim().normalize("NFC").replace(/\s+/gu, " "));

  return data.lessons.flatMap((lesson) => {
    const module = modules.get(lesson.moduleId);
    const course = module && courses.get(module.courseId);
    const subject = course && subjects.get(course.subjectId);
    if (!course || !subject || (filters.subjectId && filters.subjectId !== subject.id)
      || (filters.courseId && filters.courseId !== course.id)) return [];
    const content = contents.get(lesson.id);
    const fields: [KnowledgeType, string | undefined][] = [
      ["title", lesson.title], ["description", lesson.description], ["theory", content?.theory],
      ["practice", content?.practice], ["note", notes.get(lesson.id)], ["review", content?.review],
    ];
    for (const title of resourceTitles.get(lesson.id) ?? []) fields.push(["resource", title]);
    return fields.flatMap(([type, field], index) => {
      if (!field?.trim() || (filters.type && type !== filters.type) || (!query && !filters.type && type !== "title")) return [];
      const source = field.normalize("NFC").replace(/\s+/gu, " ");
      const match = normalize(source).indexOf(query);
      if (match < 0) return [];
      const start = Math.max(0, match - 45);
      const end = start + 150;
      const excerpt = `${start ? "…" : ""}${source.slice(start, end)}${end < source.length ? "…" : ""}`;
      return [{
        key: JSON.stringify([lesson.id, index]), lessonTitle: lesson.title, courseTitle: course.title,
        subjectTitle: subject.title, type, excerpt, url: lessonPath(subject.id, course.id, lesson.id, resultTabs[type]),
      }];
    });
  });
}
