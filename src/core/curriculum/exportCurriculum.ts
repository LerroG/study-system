import { curriculumFormat, curriculumVersion } from "../../schemas/curriculumSchemas";
import type { EducationMaterials } from "../../types";
import type { Curriculum } from "../../types/curriculum";
import { getOrderedItems } from "../../utils/order";
import { lessonStatusLabels, subjectPriorityLabels } from "../../utils/education";
import { checkCurriculumSize, validateCurriculum } from "./parseCurriculum";

export type CurriculumExportFormat = "json" | "md" | "txt";
export type CurriculumExportScope = { subjectIds?: ReadonlySet<string>; courseId?: string };

function groupBy<T>(items: readonly T[], getKey: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = getKey(item);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  return groups;
}

export function exportCurriculum(
  data: EducationMaterials, scope: CurriculumExportScope = {}, includeStatuses = false,
): Curriculum {
  const course = scope.courseId === undefined ? undefined : data.courses.find(({ id }) => id === scope.courseId);
  if (scope.courseId !== undefined && !course) throw new Error("Учебная программа не найдена.");
  const courses = groupBy(course ? [course] : data.courses, (item) => item.subjectId);
  const modules = groupBy(data.modules, (item) => item.courseId);
  const lessons = groupBy(data.lessons, (item) => item.moduleId);
  const all = () => true;

  return {
    format: curriculumFormat,
    schemaVersion: curriculumVersion,
    subjects: data.subjects.filter(({ id }) => (!course || id === course.subjectId) &&
      (!scope.subjectIds || scope.subjectIds.has(id))).map((subject) => ({
      title: subject.title,
      description: subject.description,
      priority: subject.priority,
      courses: (courses.get(subject.id) ?? []).map((course) => ({
        title: course.title,
        description: course.description,
        modules: getOrderedItems(modules.get(course.id) ?? [], all).map((module) => ({
          title: module.title,
          lessons: getOrderedItems(lessons.get(module.id) ?? [], all).map((lesson) => ({
            title: lesson.title,
            description: lesson.description,
            estimatedMinutes: lesson.estimatedMinutes,
            ...(includeStatuses ? { status: lesson.status } : {}),
          })),
        })),
      })),
    })),
  };
}

export function serializeCurriculum(curriculum: Curriculum, format: CurriculumExportFormat): string {
  if (format === "json") {
    validateCurriculum(curriculum);
    const formatted = JSON.stringify(curriculum, null, 2);
    try {
      checkCurriculumSize(new TextEncoder().encode(formatted).length);
      return formatted;
    } catch {
      const compact = JSON.stringify(curriculum);
      checkCurriculumSize(new TextEncoder().encode(compact).length);
      return compact;
    }
  }

  const lines: string[] = [];
  const markdown = format === "md";
  const escape = (line: string) => markdown ? line.replace(/[&<>]/g, (symbol) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[symbol] ?? symbol).replace(/[\\`*_{}[\]()#!|~.+-]/g, "\\$&") : line;
  const title = (value: string) => escape(value.replace(/\s*\r?\n\s*/g, " "));
  function description(value?: string, indent = "") {
    if (value) lines.push("", ...value.split(/\r?\n/).map((line) => indent + escape(line)));
  }

  for (const subject of curriculum.subjects) {
    lines.push(`${markdown ? "# " : ""}${title(subject.title)}`);
    if (subject.priority) lines.push("", `Приоритет — ${subjectPriorityLabels[subject.priority]}`);
    description(subject.description);
    for (const course of subject.courses) {
      lines.push("", `${markdown ? "## " : "  "}${title(course.title)}`);
      description(course.description, markdown ? "" : "  ");
      for (const module of course.modules) {
        lines.push("", `${markdown ? "### " : "    "}${title(module.title)}`, "");
        module.lessons.forEach((lesson, index) => {
          const status = lesson.status ? ` · ${lessonStatusLabels[lesson.status]}` : "";
          lines.push(`${markdown ? "" : "      "}${index + 1}. ${title(lesson.title)} — ${lesson.estimatedMinutes} мин${status}`);
          description(lesson.description, markdown ? "    " : "         ");
        });
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}
