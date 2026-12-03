import { describe, expect, it } from "vitest";
import { createDemoEducationData } from "../../data/mockData";
import { emptyLessonMaterials } from "../../schemas/lessonMaterialSchemas";
import type { LessonMaterials } from "../../schemas/lessonMaterialSchemas";
import type { EducationMaterials } from "../../types";
import { curriculumExample } from "./aiInstruction";
import { detectConflicts } from "./detectConflicts";
import { exportCurriculum, serializeCurriculum } from "./exportCurriculum";
import { parseCurriculum } from "./parseCurriculum";
import { prepareImport } from "./prepareImport";

const options = { subjects: {}, preserveStatuses: false };
const epoch = "2026-12-01T00:00:00.000Z";
const empty: EducationMaterials & LessonMaterials = { subjects: [], courses: [], modules: [], lessons: [], ...emptyLessonMaterials() };

function importDocument(document: typeof curriculumExample, existing = empty) {
  const parsed = parseCurriculum(serializeCurriculum(document, "json"));
  const preview = JSON.stringify(detectConflicts(parsed, existing, options));
  return prepareImport(parsed, existing, options, preview, undefined, epoch);
}

describe("Curriculum materials", () => {
  it("imports version 1 and version 2 without creating empty lesson content", () => {
    const document = structuredClone(curriculumExample);
    const lesson = document.subjects[0].courses[0].modules[0].lessons[0];
    document.schemaVersion = 1;
    expect(() => parseCurriculum(JSON.stringify(document))).toThrow(/поддерживаются с версии 2/);
    delete lesson.content;
    expect(importDocument(document).materials).toMatchObject(emptyLessonMaterials());
    document.schemaVersion = 2;
    lesson.content = { theory: "   " };
    expect(importDocument(document).materials).toMatchObject(emptyLessonMaterials());
  });

  it("round-trips public content while excluding personal notes, chat links, history and session notes", () => {
    const original = createDemoEducationData();
    original.lessonNotes = [{ lessonId: "algebra-1", content: "Личный текст", createdAt: epoch, updatedAt: epoch }];
    original.learningResources = [
      { id: "public", lessonId: "algebra-1", type: "website", title: "Справочник", url: "https://example.org", createdAt: epoch },
      { id: "private", lessonId: "algebra-1", type: "chat", title: "Личный чат", url: "https://chatgpt.com/c/private", createdAt: epoch },
    ];
    const scope = { courseId: "entrance-math" };
    const without = serializeCurriculum(exportCurriculum(original, scope), "json");
    expect(without).not.toMatch(/"content"|"resources"/u);
    const document = exportCurriculum(original, scope, false, true);
    const json = serializeCurriculum(document, "json");
    expect(json).not.toMatch(/Личный|chatgpt|lessonNotes|reviewRecords|studySessions|createdAt/u);
    const { materials } = importDocument(document);
    expect(materials.lessonContents).toEqual([expect.objectContaining({
      lessonId: materials.lessons[0].id, theory: original.lessonContents[0].theory,
      practice: original.lessonContents[0].practice, review: original.lessonContents[0].review,
    })]);
    expect(materials.learningResources).toEqual([expect.objectContaining({ lessonId: materials.lessons[0].id, title: "Справочник" })]);
    expect(exportCurriculum(materials, {}, false, true)).toEqual(document);
    expect(serializeCurriculum(document, "md")).toContain("#### Дроби");
    expect(serializeCurriculum(document, "md")).toContain("##### Теория");
    expect(serializeCurriculum(document, "md")).not.toContain("Личный");

    const existing = { ...original, subjects: original.subjects.map((subject) => ({ ...subject, title: `Существующее ${subject.title}` })) };
    const combined = importDocument(document, existing).materials;
    expect(combined.lessonNotes).toEqual(original.lessonNotes);
    expect(combined.lessonContents.slice(0, original.lessonContents.length)).toEqual(original.lessonContents);
    expect(combined.learningResources.slice(0, original.learningResources.length)).toEqual(original.learningResources);
  });
});
