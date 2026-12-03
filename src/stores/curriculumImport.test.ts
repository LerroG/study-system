import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get, set } from "idb-keyval";
import { curriculumExample } from "../core/curriculum/aiInstruction";
import { detectConflicts } from "../core/curriculum/detectConflicts";
import { getLocalDate } from "../core/planner/calendar";
import { createDemoEducationData } from "../data/mockData";
import { educationDataSchema } from "../schemas/educationSchemas";
import { readStoredEducationRecord } from "../storage/indexedDbStorage";
import type { Curriculum, CurriculumImportOptions } from "../types/curriculum";
import { selectEducationData } from "../utils/backup";
import { emptyEducationData, useEducationSession, useEducationStore } from "./educationStore";

vi.mock("idb-keyval", () => ({ createStore: vi.fn(), del: vi.fn(), get: vi.fn(), set: vi.fn() }));

const state = useEducationStore.getState;
const now = new Date(2026, 11, 2, 10);
const date = getLocalDate(now);
const data: Curriculum = {
  ...curriculumExample, subjects: [{
    title: "Статистика",
    courses: [{ title: "Распределения", modules: [{ title: "Введение", lessons: [
      {
        title: "Частоты", estimatedMinutes: 20, status: "completed", content: { theory: "Абсолютная частота" },
        resources: [{ title: "Таблица", url: "https://example.org/frequencies", type: "documentation" }],
      },
      { title: "Гистограммы", estimatedMinutes: 30 },
    ] }] }],
  }],
};
const options: CurriculumImportOptions = { subjects: {}, preserveStatuses: true };
const preview = (document = data, choices = options) => JSON.stringify(detectConflicts(document, state(), choices));
let persisted: unknown;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  persisted = undefined;
  vi.mocked(get).mockReset().mockImplementation(async () => structuredClone(persisted));
  vi.mocked(set).mockReset().mockImplementation(async (_key, value) => { persisted = structuredClone(value); });
  useEducationSession.setState({ status: "ready", replacing: false });
  useEducationStore.setState(emptyEducationData());
  await state().replaceEducationData(emptyEducationData());
  vi.mocked(set).mockClear();
});

afterEach(async () => {
  await readStoredEducationRecord();
  vi.useRealTimers();
});

describe("curriculum persistence and planner integration", () => {
  it("allows preview and cancellation without a write and rejects a completely skipped import", async () => {
    const before = selectEducationData(state());
    expect(preview()).toContain('"importCourse":true');
    expect(set).not.toHaveBeenCalled();
    const cancelled = { ...options, subjects: { 0: { include: false, courses: {} } } };
    expect(await state().importCurriculum(data, cancelled, preview(data, cancelled))).toMatchObject({ ok: false });
    expect(selectEducationData(state())).toEqual(before);
    expect(set).not.toHaveBeenCalled();
  });

  it("commits once, publishes after the write, and leaves today's plan until explicit recalculation", async () => {
    const before = state().dailyPlans;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const save = vi.mocked(set).getMockImplementation()!;
    vi.mocked(set).mockImplementationOnce(async (key, value) => {
      await gate;
      await save(key, value);
    });
    const pending = state().importCurriculum(data, options, preview());
    await Promise.resolve();
    expect(set).toHaveBeenCalledTimes(1);
    expect(state().courses).toEqual([]);
    expect(state().lessonContents).toEqual([]);
    expect(state().learningResources).toEqual([]);
    expect(await state().importCurriculum(data, options, preview())).toMatchObject({ ok: false });
    expect(state().createSubject({ title: "География", priority: "medium", description: "" }).ok).toBe(false);

    release();
    const result = await pending;
    expect(result).toMatchObject({ ok: true, counts: { subjects: 1, courses: 1, modules: 1, lessons: 2 } });
    if (!result.ok) throw new Error(result.error);
    expect(set).toHaveBeenCalledTimes(1);
    const imported = state().lessons.find(({ title }) => title === "Частоты")!;
    expect(state().lessonContents).toMatchObject([{ lessonId: imported.id, theory: "Абсолютная частота" }]);
    expect(state().learningResources).toMatchObject([{ lessonId: imported.id, type: "documentation" }]);
    expect(state().dailyPlans).toBe(before);
    expect(state().reviewSchedules).toEqual([]);
    expect(state().studySessions).toEqual([]);
    expect(state().reviewRecords).toEqual([]);
    expect(persisted).toMatchObject({ version: 4, state: selectEducationData(state()) });
    expect(state().recalculateTodayPlan(true).ok).toBe(true);
    expect(state().dailyPlans[0].tasks).toMatchObject([{ lessonTitle: "Гистограммы", type: "study" }]);

    expect(await state().scheduleCompletedLessons(result.completedLessonIds)).toEqual({ ok: true });
    const afterSchedule = await readStoredEducationRecord();
    expect(state().reviewSchedules).toEqual([{ lessonId: result.completedLessonIds[0], intervalDays: 1, dueDate: "2026-12-03" }]);
    expect(await state().scheduleCompletedLessons(result.completedLessonIds)).toEqual({ ok: true });
    expect(await readStoredEducationRecord()).toEqual(afterSchedule);
    expect(state().studySessions).toEqual([]);
    expect(state().reviewRecords).toEqual([]);
  });

  it("keeps saved and in-memory data on error and allows retry without duplicating records", async () => {
    await state().replaceEducationData(createDemoEducationData());
    const before = selectEducationData(state());
    const record = await readStoredEducationRecord();
    vi.mocked(set).mockRejectedValueOnce(new Error("QuotaExceededError"));
    expect(await state().importCurriculum(data, options, preview())).toMatchObject({ ok: false, error: expect.stringContaining("IndexedDB") });
    expect(selectEducationData(state())).toEqual(before);
    expect(await readStoredEducationRecord()).toEqual(record);
    expect(await state().importCurriculum(data, options, preview())).toMatchObject({ ok: true });
    expect(state().subjects.filter(({ title }) => title === "Статистика")).toHaveLength(1);
  });

  it("preserves history, completed tasks, and the active session during import and optional recalculation", async () => {
    await state().replaceEducationData(createDemoEducationData());
    expect(state().createManualSession({
      id: "previous-review", lessonId: "algebra-1", type: "review", result: "good", studyDate: date, durationSeconds: 90,
    }).ok).toBe(true);
    const [first, second] = state().dailyPlans[0].tasks;
    expect(state().updatePlannedTask(date, first.id, "complete_lesson", 120).ok).toBe(true);
    expect(state().startSession({ lessonId: second.lessonId, type: "study", plannedTaskId: second.id }).ok).toBe(true);
    const before = selectEducationData(state());
    expect(await state().importCurriculum(data, options, preview())).toMatchObject({ ok: true });
    expect(state().dailyPlans).toBe(before.dailyPlans);
    expect(state().activeSession).toBe(before.activeSession);
    expect(state().studySessions).toBe(before.studySessions);
    expect(state().reviewRecords).toBe(before.reviewRecords);
    expect(state().reviewRecords).toHaveLength(1);
    expect(state().reviewSchedules).toBe(before.reviewSchedules);
    expect(state().recalculateTodayPlan(true).ok).toBe(true);
    expect(state().activeSession).toBe(before.activeSession);
    expect(state().dailyPlans[0].tasks).toEqual(expect.arrayContaining(before.dailyPlans[0].tasks));
    expect(educationDataSchema.safeParse(selectEducationData(state())).success).toBe(true);
  });

  it("rejects a stale preview before writing if an existing direction appears", async () => {
    const reviewed = preview();
    expect(state().createSubject({ title: "  СТАТИСТИКА ", priority: "medium", description: "" }).ok).toBe(true);
    await readStoredEducationRecord();
    vi.mocked(set).mockClear();
    expect(await state().importCurriculum(data, options, reviewed)).toMatchObject({ ok: false, error: expect.stringContaining("Конфликты изменились") });
    expect(state().courses).toEqual([]);
    expect(set).not.toHaveBeenCalled();
  });
});
