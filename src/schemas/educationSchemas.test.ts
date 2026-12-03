import { describe, expect, it } from "vitest";
import { emptyPlannerData } from "../core/planner/defaults";
import { emptySessionData } from "../core/sessions";
import { emptyLessonMaterials } from "./lessonMaterialSchemas";
import { emptyAssistantData } from "./assistantSchemas";
import {
  courseSchema, educationDataSchema, lessonSchema, lessonStatusSchema, moduleSchema, prioritySchema, subjectSchema,
} from "./educationSchemas";
import type { EducationMaterials } from "../types";
import { getBackupFilename, parseEducationBackup, serializeEducationBackup } from "../utils/backup";

function legacySnapshot(): EducationMaterials {
  return {
    subjects: [{ id: "shared", title: "Алгебра", priority: "high", isActive: true }],
    courses: [{ id: "shared", subjectId: "shared", title: "Основы" }],
    modules: [{ id: "shared", courseId: "shared", title: "Уравнения", order: 0 }],
    lessons: [{ id: "shared", moduleId: "shared", title: "Решение", order: 0, estimatedMinutes: 15, status: "completed" }],
  };
}

const snapshot = () => ({ ...legacySnapshot(), ...emptyPlannerData(), ...emptySessionData(), ...emptyLessonMaterials(), ...emptyAssistantData() });

describe("education schemas", () => {
  it("accepts an empty snapshot and allows the same ID in different groups", () => {
    const empty = {
      subjects: [], courses: [], modules: [], lessons: [],
      ...emptyPlannerData(), ...emptySessionData(), ...emptyLessonMaterials(), ...emptyAssistantData(),
    };
    expect(educationDataSchema.parse(empty)).toEqual(empty);
    expect(educationDataSchema.parse(snapshot())).toEqual(snapshot());
  });

  it("validates required fields, titles, identifiers, priorities and statuses", () => {
    const { subjects: [subject], courses: [course], modules: [module], lessons: [lesson] } = snapshot();
    expect(subjectSchema.safeParse({ ...subject, isActive: undefined }).success).toBe(false);
    expect(subjectSchema.safeParse({ ...subject, priority: "urgent" }).success).toBe(false);
    expect(courseSchema.safeParse({ ...course, subjectId: " " }).success).toBe(false);
    expect(moduleSchema.safeParse({ ...module, title: "\t " }).success).toBe(false);
    expect(lessonSchema.safeParse({ ...lesson, id: "" }).success).toBe(false);
    expect(lessonSchema.safeParse({ ...lesson, status: "unknown" }).success).toBe(false);
    expect(educationDataSchema.safeParse({ ...snapshot(), lessons: undefined }).success).toBe(false);
    expect(prioritySchema.options).toEqual(["low", "medium", "high"]);
    expect(lessonStatusSchema.options).toEqual(["not_started", "in_progress", "completed"]);
  });

  it.each([0, -1, 2.5, Infinity, Number.MAX_SAFE_INTEGER + 1])("rejects invalid duration %s", (duration) => {
    expect(lessonSchema.safeParse({ ...snapshot().lessons[0], estimatedMinutes: duration }).success).toBe(false);
  });

  it.each([-1, 0.5])("rejects invalid order %s", (order) => {
    expect(moduleSchema.safeParse({ ...snapshot().modules[0], order }).success).toBe(false);
    expect(lessonSchema.safeParse({ ...snapshot().lessons[0], order }).success).toBe(false);
  });

  it.each(["subjects", "courses", "modules", "lessons"] as const)("rejects duplicate IDs in %s", (group) => {
    const data = snapshot();
    const result = educationDataSchema.safeParse({ ...data, [group]: [...data[group], data[group][0]] });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(expect.objectContaining({ path: [group, 1, "id"] }));
  });

  it.each([
    ["courses", "subjectId"], ["modules", "courseId"], ["lessons", "moduleId"],
  ] as const)("rejects missing parents in %s", (group, parentKey) => {
    const data = snapshot();
    const result = educationDataSchema.safeParse({ ...data, [group]: [{ ...data[group][0], [parentKey]: "missing" }] });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(expect.objectContaining({ path: [group, 0, parentKey] }));
  });

  it("validates sequence per parent independently of array order", () => {
    const data = snapshot();
    data.courses.push({ ...data.courses[0], id: "other-course" });
    data.modules.unshift(
      { ...data.modules[0], id: "second-module", order: 1 },
      { ...data.modules[0], id: "other-module", courseId: "other-course" },
    );
    data.lessons.unshift(
      { ...data.lessons[0], id: "other-lesson", moduleId: "other-module" },
      { ...data.lessons[0], id: "second-lesson", order: 1 },
    );
    expect(educationDataSchema.parse(data)).toEqual(data);
    data.modules[0].order = 2;
    data.lessons[1].order = 0;
    const result = educationDataSchema.safeParse(data);
    expect(result.error?.issues.map(({ path }) => path)).toEqual([
      ["modules", 0, "order"], ["lessons", 2, "order"],
    ]);
  });
});

describe("education backups", () => {
  const exportedAt = "2026-11-30T10:20:00.000Z";

  it("round-trips the snapshot and leaves computed fields and actions out of the backup", () => {
    const data = { ...snapshot(), extra: { progress: 100 }, toggle: () => {} };
    const serialized = serializeEducationBackup(data, new Date(exportedAt));
    expect(JSON.parse(serialized)).toEqual({ schemaVersion: 5, exportedAt, data: snapshot() });
    expect(parseEducationBackup(serialized)).toEqual(snapshot());
    expect(getBackupFilename(new Date(2026, 10, 30, 7, 5))).toBe("study-system-backup-2026-11-30-0705.json");
  });

  it("distinguishes malformed JSON, invalid envelopes and invalid snapshots", () => {
    expect(() => parseEducationBackup("{")).toThrow("корректный JSON");
    expect(() => parseEducationBackup(JSON.stringify({ schemaVersion: 1, exportedAt: "today", data: snapshot() }))).toThrow();
    expect(() => parseEducationBackup(JSON.stringify({ schemaVersion: 1, exportedAt, data: [] }))).toThrow();
    expect(() => parseEducationBackup(JSON.stringify({ schemaVersion: 1, exportedAt }))).toThrow();
  });

  it("migrates a version 1 backup with default settings and empty planning history", () => {
    const data = parseEducationBackup(JSON.stringify({ schemaVersion: 1, exportedAt, data: legacySnapshot() }));
    expect(data).toEqual(snapshot());
  });

  it.each([0, 6])("rejects unsupported version %s", (schemaVersion) => {
    expect(() => parseEducationBackup(JSON.stringify({ schemaVersion, exportedAt, data: snapshot() })))
      .toThrow(`Версия данных ${schemaVersion} не поддерживается`);
  });

  it("rejects an orphan in otherwise valid JSON", () => {
    const data = legacySnapshot();
    data.subjects = [];
    expect(() => parseEducationBackup(JSON.stringify({ schemaVersion: 1, exportedAt, data })))
      .toThrow("Направление не найдено");
  });
});
