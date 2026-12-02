import { describe, expect, it } from "vitest";
import { curriculumMaxBytes, curriculumMaxEntities } from "../../schemas/curriculumSchemas";
import type { EducationMaterials } from "../../types";
import type { Curriculum, CurriculumImportOptions } from "../../types/curriculum";
import { parseEducationBackup } from "../../utils/backup";
import { curriculumExample } from "./aiInstruction";
import { detectConflicts } from "./detectConflicts";
import { exportCurriculum, serializeCurriculum } from "./exportCurriculum";
import { parseCurriculum } from "./parseCurriculum";
import { prepareImport } from "./prepareImport";

const empty: EducationMaterials = { subjects: [], courses: [], modules: [], lessons: [] };
const options: CurriculumImportOptions = { subjects: {}, preserveStatuses: false };

function fixture(): Curriculum {
  const subject = {
    title: "Математика", description: "Основы", priority: "high" as const,
    courses: [
      { title: "Алгебра", description: "Теория", modules: [
        { title: "Векторы", lessons: [
          { title: "Сложение", estimatedMinutes: 15, status: "completed" as const },
          { title: "Умножение", estimatedMinutes: 25, status: "in_progress" as const },
        ] },
        { title: "Матрицы", lessons: [{ title: "Строки", description: "Практика", estimatedMinutes: 20, status: "not_started" as const }] },
      ] },
      { title: "Геометрия", modules: [] },
    ],
  };
  return { ...curriculumExample, subjects: [subject, { title: "Физика", courses: [] }] };
}

function apply(document: Curriculum, current = empty, choices = options, createId?: () => string) {
  return prepareImport(document, current, choices, JSON.stringify(detectConflicts(document, current, choices)), createId);
}

describe("curriculum validation", () => {
  it("accepts the AI example as plain JSON, in a Markdown code block, and with a BOM", () => {
    const json = JSON.stringify(curriculumExample);
    expect(parseCurriculum(json)).toEqual(curriculumExample);
    expect(parseCurriculum("\uFEFF\n```JSON\r\n" + json + "\r\n```")).toEqual(curriculumExample);
    expect(parseCurriculum("~~~\n" + json + "\n~~~")).toEqual(curriculumExample);
  });

  it.each([
    ["{", /синтаксис JSON/],
    ["# Математика", /синтаксис JSON/],
    [JSON.stringify({ schemaVersion: 3, exportedAt: "2026-12-02", data: {} }), /резервная копия/],
    [JSON.stringify({ ...curriculumExample, schemaVersion: 2 }), /schemaVersion/],
    [JSON.stringify({ ...curriculumExample, format: "unknown" }), /format/],
    [JSON.stringify({ ...curriculumExample, subjects: "wrong" }), /subjects/],
    [JSON.stringify({ ...curriculumExample, subjects: [{ title: "  ", courses: [] }] }), /subjects\.0\.title/],
    [JSON.stringify({ ...curriculumExample, subjects: [{ title: "ok", priority: "urgent", courses: [] }] }), /subjects\.0\.priority/],
    [JSON.stringify({ ...curriculumExample, subjects: [{ title: "ok", courses: [], id: "internal" }] }), /subjects\.0\.id/],
  ])("rejects invalid input with actionable feedback", (json, error) => {
    expect(() => parseCurriculum(json)).toThrow(error);
  });

  it("rejects wrong lesson duration, status, and oversize input", () => {
    const data = fixture();
    const lesson = data.subjects[0].courses[0].modules[0].lessons[0];
    for (const minutes of [-1, 0, 1.5, "30"]) {
      expect(() => parseCurriculum(JSON.stringify(data).replace(`"estimatedMinutes":${lesson.estimatedMinutes}`,
        `"estimatedMinutes":${JSON.stringify(minutes)}`))).toThrow(/subjects\.0\.courses\.0\.modules\.0\.lessons\.0\.estimatedMinutes/);
    }
    expect(() => parseCurriculum(JSON.stringify(data).replace('"completed"', '"done"'))).toThrow(/lessons\.0\.status/);
    expect(() => parseCurriculum("я".repeat(curriculumMaxBytes / 2 + 1))).toThrow(/Размер/);
    const subjects = Array.from({ length: curriculumMaxEntities + 1 }, () => ({ title: "Тема", courses: [] }));
    expect(() => parseCurriculum(JSON.stringify({ ...data, subjects }))).toThrow(/записей/);
  });
});

describe("curriculum import and export", () => {
  it("normalizes multiple subjects and courses with new IDs, links, array order, and defaults", () => {
    let index = 0;
    const { added } = apply(fixture(), empty, options, () => `id-${++index}`);
    expect(added.subjects.map(({ title, priority }) => [title, priority])).toEqual([["Математика", "high"], ["Физика", "medium"]]);
    expect(added.courses.map(({ title, subjectId }) => [title, subjectId])).toEqual([["Алгебра", "id-1"], ["Геометрия", "id-1"]]);
    expect(added.modules.map(({ title, order, courseId }) => [title, order, courseId]))
      .toEqual([["Векторы", 0, "id-2"], ["Матрицы", 1, "id-2"]]);
    expect(added.lessons.map(({ status, order, moduleId }) => [status, order, moduleId]))
      .toEqual([["not_started", 0, "id-3"], ["not_started", 1, "id-3"], ["not_started", 0, "id-6"]]);
    expect(index).toBe(9);
    expect(() => apply(fixture(), empty, options, () => "same-id")).toThrow();
  });

  it("applies only selected directions and programs and keeps provided statuses when enabled", () => {
    const choices = {
      preserveStatuses: true,
      subjects: { 0: { include: true, courses: { 1: { include: false } } }, 1: { include: false, courses: {} } },
    };
    const { added } = apply(fixture(), empty, choices);
    expect(added.subjects).toHaveLength(1);
    expect(added.courses.map(({ title }) => title)).toEqual(["Алгебра"]);
    expect(added.lessons.map(({ status }) => status)).toEqual(["completed", "in_progress", "not_started"]);
  });

  it("requires a destination for a matching subject and leaves its properties intact when adding a course", () => {
    const original = { id: "subject", title: "  МАТЕМАТИКА ", description: "Мои заметки", priority: "low" as const, isActive: false };
    const current = { ...empty, subjects: [original] };
    const data = { ...curriculumExample, subjects: [fixture().subjects[0]] };
    expect(detectConflicts(data, current, options)[0].matches).toEqual(["subject"]);
    expect(() => apply(data, current)).toThrow(/целевое направление/);
    const choices: CurriculumImportOptions = {
      ...options, subjects: { 0: { include: true, destination: { kind: "existing", id: "subject" }, courses: {} } },
    };
    const { materials, added } = apply(data, current, choices);
    expect(materials.subjects).toEqual([original]);
    expect(added.courses.every(({ subjectId }) => subjectId === original.id)).toBe(true);
    expect(apply(data, current, {
      ...options, subjects: { 0: { include: true, destination: { kind: "new" }, courses: {} } },
    }).materials.subjects).toHaveLength(2);
  });

  it("checks duplicates across a target and the same import, requiring confirmation for each copy", () => {
    const root = fixture().subjects[0];
    const [course] = root.courses;
    const document = { ...curriculumExample, subjects: [{ ...root, title: "Другая тема", courses: [
      { ...course, title: " Линейная    алгебра" }, { ...course, title: "ЛИНЕЙНАЯ алгебра " },
    ] }] };
    const target = { id: "target", title: "Математика", priority: "low" as const, isActive: true };
    const current = { ...empty, subjects: [target] };
    const choices: CurriculumImportOptions = {
      ...options, subjects: { 0: { include: true, destination: { kind: "existing", id: target.id }, courses: {} } },
    };
    const rows = detectConflicts(document, current, choices);
    expect(rows[0].matches).toEqual([]);
    expect(rows[0].courses.map(({ importCourse }) => importCourse)).toEqual([true, false]);
    const conflict = rows[0].courses[1].conflict;
    expect(conflict).toBeTruthy();
    choices.subjects[0]!.courses[1] = { include: true, confirmedConflict: conflict };
    expect(apply(document, current, choices).added.courses).toHaveLength(2);
    expect(apply(document, current, options).added.courses).toHaveLength(1);
  });

  it("rejects a stale preview if a matching program appears, then skips or imports an explicit copy", () => {
    const data = curriculumExample;
    const { materials } = apply(data);
    const subjectId = materials.subjects[0].id;
    const choices: CurriculumImportOptions = {
      ...options, subjects: { 0: { include: true, destination: { kind: "existing", id: subjectId }, courses: {} } },
    };
    const prior = { ...materials, courses: [] };
    expect(() => prepareImport(data, materials, choices, JSON.stringify(detectConflicts(data, prior, choices))))
      .toThrow(/Конфликты изменились/);
    expect(() => apply(data, materials, choices)).toThrow(/Выберите материалы/);
    const { conflict } = detectConflicts(data, materials, choices)[0].courses[0];
    choices.subjects[0]!.courses[0] = { include: true, confirmedConflict: conflict };
    const copy = apply(data, materials, choices);
    expect(copy.materials.courses).toHaveLength(2);
    expect(copy.added.courses[0].id).not.toBe(materials.courses[0].id);
  });

  it("round-trips a single course with its parent, ordering and content while regenerating IDs", () => {
    const keep = { ...options, preserveStatuses: true };
    const { materials } = apply(fixture(), empty, keep);
    const { id: courseId } = materials.courses[0];
    const json = serializeCurriculum(exportCurriculum({
      ...materials, modules: materials.modules.toReversed(), lessons: materials.lessons.toReversed(),
    }, { courseId }, true), "json");
    const document = parseCurriculum(json);
    expect(document.subjects).toHaveLength(1);
    expect(document.subjects[0]).toMatchObject({ title: "Математика", description: "Основы", priority: "high" });
    expect(document.subjects[0].courses).toEqual([fixture().subjects[0].courses[0]]);
    const imported = apply(document, empty, keep).materials;
    expect(imported.lessons.map(({ id }) => id)).not.toEqual(materials.lessons.map(({ id }) => id));
    expect(exportCurriculum(imported, {}, true)).toEqual(exportCurriculum(materials, { courseId }, true));
    expect(() => parseEducationBackup(json)).toThrow();
  });

  it("exports all or selected directions to three formats and leaves statuses out by default", () => {
    const { materials } = apply(fixture(), empty, { ...options, preserveStatuses: true });
    const document = exportCurriculum(materials);
    expect(document.subjects).toHaveLength(2);
    expect(exportCurriculum(materials, { subjectIds: new Set([materials.subjects[1].id]) }).subjects)
      .toEqual([document.subjects[1]]);
    const json = serializeCurriculum(document, "json");
    expect(json).not.toMatch(/"(status|id|order|isActive|studySessions|reviewSchedules|dailyPlans)"/);
    expect(serializeCurriculum(document, "md")).toContain("## Алгебра");
    expect(serializeCurriculum(document, "txt")).toContain("1. Сложение — 15 мин");
    expect(serializeCurriculum(exportCurriculum(materials, {}, true), "txt")).toContain("Завершён");
  });
});
