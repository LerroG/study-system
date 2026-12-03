import { get, set } from "idb-keyval";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultContextOptions } from "../core/assistant/context";
import { getOpenExchange } from "../core/assistant/exchange";
import { previewAssistantResult, parseAssistantResult } from "../core/assistant/result";
import { exportCurriculum, serializeCurriculum } from "../core/curriculum/exportCurriculum";
import { getLocalDate } from "../core/planner/calendar";
import { createDemoEducationData } from "../data/mockData";
import { assistantFormat, assistantVersion, emptyAssistantData } from "../schemas/assistantSchemas";
import { educationDataSchema } from "../schemas/educationSchemas";
import { readStoredEducationRecord } from "../storage/indexedDbStorage";
import type { SessionResult, SessionResultImportOptions, TeachingMode } from "../types/assistant";
import { parseEducationBackup, selectEducationData, serializeEducationBackup } from "../utils/backup";
import { emptyEducationData, useEducationSession, useEducationStore } from "./educationStore";

vi.mock("idb-keyval", () => ({ createStore: vi.fn(), del: vi.fn(), get: vi.fn(), set: vi.fn() }));

const state = useEducationStore.getState;
const start = new Date(2026, 11, 3, 10);
const today = getLocalDate(start);
const yesterday = "2026-12-02";
const studyLesson = "functions-4";
const reviewLesson = "algebra-1";
let persisted: unknown;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(start);
  vi.mocked(get).mockImplementation(async () => structuredClone(persisted));
  vi.mocked(set).mockReset().mockImplementation(async (_name, value) => { persisted = structuredClone(value); });
  useEducationSession.setState({ status: "ready", replacing: false });
  useEducationStore.setState(emptyEducationData());
  await state().replaceEducationData(createDemoEducationData());
  vi.mocked(set).mockClear();
});

afterEach(async () => {
  await readStoredEducationRecord();
  vi.useRealTimers();
});

async function prepare(lessonId = studyLesson, mode: TeachingMode = "study", linkTask = true) {
  const pending = await state().prepareAssistantExchange(lessonId, mode, defaultContextOptions, linkTask);
  if (!pending.ok) throw new Error(pending.error);
  return pending.value;
}

function answer(requestId: string, changes: Partial<SessionResult["result"]> = {}): SessionResult {
  return {
    format: assistantFormat, schemaVersion: assistantVersion, requestId,
    result: { lessonOutcome: "completed", summary: "Проверил решение", coveredTopics: ["Углы"],
      mistakes: ["Ошибка в знаке"], nextSteps: ["Решить похожую задачу"], ...changes },
  };
}

function options(document: SessionResult, lessonId = studyLesson): SessionResultImportOptions {
  const preview = previewAssistantResult(state(), lessonId, document, new Date());
  return {
    lessonOutcome: document.result.lessonOutcome, reviewRating: document.result.suggestedReviewRating,
    expectedMaterialRevision: preview.revision, expectedSessionId: preview.exchange.sessionId ?? null, durationSeconds: 160,
    studyDate: preview.exchange.sessionId ? undefined : today, difficulty: 3, confirmMaterialConflict: false,
    reflection: {
      summary: document.result.summary, coveredTopics: document.result.coveredTopics,
      mistakes: document.result.mistakes, nextSteps: document.result.nextSteps,
    },
    materials: {},
  };
}

describe("assistant exchange with persisted sessions", () => {
  it("binds a request made before starting the timer, completes the planned session once and schedules a review", async () => {
    const first = await prepare();
    const id = first.exchange.requestId;
    const taskId = first.exchange.plannedTaskId;
    expect(taskId).toBeTruthy();
    expect(state().activeSession).toBeNull();
    expect(first.prompt).toContain(id);
    expect(state().startSession({ lessonId: studyLesson, type: "study", plannedTaskId: taskId }).ok).toBe(true);
    const active = state().activeSession!;
    const sibling = await prepare(studyLesson, "practice");
    state().updateSessionNotes(active.id, "Личная заметка сессии");
    vi.setSystemTime(start.getTime() + 158_000);
    const document = parseAssistantResult(JSON.stringify(answer(id, { materials: { theory: "# Новая теория" } })));
    const before = selectEducationData(state());
    expect(previewAssistantResult(state(), studyLesson, document, new Date()).duration).toBe(158);
    expect(selectEducationData(state())).toEqual(before);
    const confirmed = options(document);
    confirmed.materials.theory = { strategy: "append", text: "# Новая теория", confirmReplacement: false };
    await readStoredEducationRecord();
    vi.mocked(set).mockClear();
    expect(await state().applyAssistantResult(studyLesson, document, confirmed)).toMatchObject({ ok: true });
    expect(set).toHaveBeenCalledTimes(1);
    expect(state().activeSession).toBeNull();
    expect(state().studySessions).toMatchObject([{
      id: active.id, lessonId: studyLesson, plannedTaskId: taskId, source: "timer", durationSeconds: 160,
      result: "lesson_completed", notes: "Личная заметка сессии", summary: "Проверил решение", mistakes: ["Ошибка в знаке"],
    }]);
    expect(state().lessons.find(({ id }) => id === studyLesson)?.status).toBe("completed");
    expect(state().reviewSchedules).toContainEqual({ lessonId: studyLesson, dueDate: "2026-12-04", intervalDays: 1 });
    expect(state().dailyPlans[0].tasks.find(({ id }) => id === taskId)?.status).toBe("completed");
    expect(state().dailyPlans[0].tasks.map(({ id }) => id)).toEqual(before.dailyPlans[0].tasks.map(({ id }) => id));
    expect(state().assistantExchanges.map(({ status }) => status)).toEqual(["applied", "obsolete"]);
    expect(state().lessonContents.find(({ lessonId }) => lessonId === studyLesson)?.theory).toBe("# Новая теория");
    expect(educationDataSchema.parse(selectEducationData(state())).studySessions).toHaveLength(1);
    expect(await state().applyAssistantResult(studyLesson, document, confirmed)).toMatchObject({ ok: false, error: expect.stringContaining("уже применён") });
    expect(() => previewAssistantResult(state(), studyLesson, answer(sibling.exchange.requestId), new Date())).toThrow(/сессия уже завершена/);
    expect(set).toHaveBeenCalledTimes(1);
  });

  it("records manual time and appends a note, then requires explicit confirmation before replacement", async () => {
    await state().saveLessonMarkdown(studyLesson, "note", "Мой текст");
    const { exchange } = await prepare(studyLesson, "test", false);
    const document = answer(exchange.requestId, { lessonOutcome: "in_progress", materials: { note: "Первое дополнение" } });
    const edits = options(document);
    edits.materials.note = { strategy: "append", text: "Первое дополнение", confirmReplacement: false };
    expect(await state().applyAssistantResult(studyLesson, document, { ...edits, durationSeconds: 0 })).toMatchObject({ ok: false });
    expect(state().studySessions).toHaveLength(0);
    expect(await state().applyAssistantResult(studyLesson, document, { ...edits, studyDate: yesterday })).toMatchObject({ ok: true });
    expect(state().studySessions[0]).toMatchObject({ source: "manual", studyDate: yesterday, durationSeconds: 160, result: "studied" });
    expect(state().lessonNotes[0].content).toBe("Мой текст\n\nПервое дополнение");
    const second = await prepare(studyLesson, "continue", false);
    const next = answer(second.exchange.requestId, { materials: { note: "Замена" } });
    const confirmation = options(next);
    confirmation.materials.note = { strategy: "replace", text: "Замена", confirmReplacement: false };
    expect(await state().applyAssistantResult(studyLesson, next, confirmation)).toMatchObject({ ok: false, error: expect.stringContaining("замену") });
    expect(state().studySessions).toHaveLength(1);
    confirmation.materials.note.confirmReplacement = true;
    expect(await state().applyAssistantResult(studyLesson, next, confirmation)).toMatchObject({ ok: true });
    expect(state().lessonNotes[0].content).toBe("Замена");
  });

  it("checks material conflicts and preserves the entire pre-confirmation snapshot if IndexedDB fails", async () => {
    const { exchange } = await prepare(studyLesson, "study", false);
    const document = answer(exchange.requestId, { materials: { note: "Импорт" } });
    const edits = options(document);
    edits.materials.note = { strategy: "append", text: "Импорт", confirmReplacement: false };
    await state().saveLessonMarkdown(studyLesson, "note", "Правка после предпросмотра");
    expect(await state().applyAssistantResult(studyLesson, document, edits)).toMatchObject({ ok: false, error: expect.stringContaining("Обновите сравнение") });
    const refreshed = previewAssistantResult(state(), studyLesson, document, new Date());
    expect(refreshed).toMatchObject({ materialConflict: true, current: { note: "Правка после предпросмотра" } });
    edits.expectedMaterialRevision = refreshed.revision;
    expect(await state().applyAssistantResult(studyLesson, document, edits)).toMatchObject({ ok: false, error: expect.stringContaining("актуальным") });
    edits.confirmMaterialConflict = true;
    const before = selectEducationData(state());
    const previousRecord = await readStoredEducationRecord();
    vi.mocked(set).mockRejectedValueOnce(new Error("quota"));
    expect(await state().applyAssistantResult(studyLesson, document, edits)).toMatchObject({ ok: false, error: expect.stringContaining("IndexedDB") });
    expect(selectEducationData(state())).toEqual(before);
    expect(await readStoredEducationRecord()).toEqual(previousRecord);
    expect(await state().applyAssistantResult(studyLesson, document, edits)).toMatchObject({ ok: true });
    expect(state().lessonNotes[0].content).toBe("Правка после предпросмотра\n\nИмпорт");
  });

  it("rejects unknown, cancelled, wrongly scoped and stale requests", async () => {
    expect(() => getOpenExchange(state(), crypto.randomUUID(), studyLesson, new Date())).toThrow(/не найдена/);
    const first = await prepare();
    expect(() => getOpenExchange(state(), first.exchange.requestId, reviewLesson, new Date())).toThrow(/другому уроку/);
    expect(await state().cancelAssistantExchange(studyLesson, first.exchange.requestId)).toMatchObject({ ok: true });
    expect(() => getOpenExchange(state(), first.exchange.requestId, studyLesson, new Date())).toThrow(/отменён/);
    const second = await prepare();
    const taskId = second.exchange.plannedTaskId!;
    expect(state().updatePlannedTask(today, taskId, "cancelled").ok).toBe(true);
    expect(() => getOpenExchange(state(), second.exchange.requestId, studyLesson, new Date())).toThrow(/задание отменено/);
    const third = await prepare(studyLesson, "study", false);
    expect(state().deleteLesson(studyLesson).ok).toBe(true);
    expect(() => getOpenExchange(state(), third.exchange.requestId, studyLesson, new Date())).toThrow(/урок удалён/);
  });

  it("adds the confirmed review grade and rejects other requests when the schedule changes", async () => {
    const first = await prepare(reviewLesson, "review", false);
    const second = await prepare(reviewLesson, "review", false);
    const noGrade = answer(first.exchange.requestId);
    expect(() => options(noGrade, reviewLesson)).toThrow(/suggestedReviewRating/);
    const result = answer(first.exchange.requestId, { suggestedReviewRating: "good" });
    const edits = { ...options(result, reviewLesson), reviewRating: "hard" as const };
    expect(await state().applyAssistantResult(reviewLesson, result, edits)).toMatchObject({ ok: true });
    expect(state().reviewRecords).toMatchObject([{ lessonId: reviewLesson, grade: "hard", date: today }]);
    expect(state().reviewSchedules).toContainEqual({ lessonId: reviewLesson, dueDate: "2026-12-05", intervalDays: 2 });
    expect(() => getOpenExchange(state(), second.exchange.requestId, reviewLesson, new Date())).toThrow(/Расписание повторения изменилось/);
  });

  it("retains the prior status and an unfinished plan task after interrupting a study session", async () => {
    const { exchange } = await prepare();
    const document = answer(exchange.requestId, { lessonOutcome: "interrupted" });
    const schedule = state().reviewSchedules;
    expect(await state().applyAssistantResult(studyLesson, document, options(document))).toMatchObject({ ok: true });
    expect(state().studySessions[0]).toMatchObject({ result: "interrupted", durationSeconds: 160 });
    expect(state().lessons.find(({ id }) => id === studyLesson)?.status).toBe("in_progress");
    expect(state().dailyPlans[0].tasks.find(({ id }) => id === exchange.plannedTaskId)?.status).toBe("pending");
    expect(state().reviewSchedules).toBe(schedule);
  });

  it("preserves duration for interrupted review without rating, schedule or task completion", async () => {
    await state().replaceEducationData({
      ...createDemoEducationData(), reviewSchedules: [{ lessonId: reviewLesson, intervalDays: 1, dueDate: yesterday }],
    });
    const { exchange } = await prepare(reviewLesson, "review", true);
    const document = answer(exchange.requestId, { lessonOutcome: "interrupted" });
    expect(exchange.plannedTaskId).toBeTruthy();
    expect(await state().applyAssistantResult(reviewLesson, document, options(document, reviewLesson))).toMatchObject({ ok: true });
    expect(state().studySessions[0]).toMatchObject({ result: "interrupted", durationSeconds: 160 });
    expect(state().reviewRecords).toEqual([]);
    expect(state().reviewSchedules[0].dueDate).toBe(yesterday);
    expect(state().dailyPlans[0].tasks.find(({ id }) => id === exchange.plannedTaskId)?.status).toBe("pending");
    expect(state().lessons.find(({ id }) => id === reviewLesson)?.status).toBe("completed");
  });

  it("restores an unfinished exchange with its timer, invalidates broken links and migrates version 4", async () => {
    const v5 = selectEducationData(state());
    const { teachingInstructions: _i, assistantExchanges: _e, ...v4 } = v5;
    expect(parseEducationBackup(JSON.stringify({ schemaVersion: 4, exportedAt: start.toISOString(), data: v4 })))
      .toEqual({ ...v4, ...emptyAssistantData() });
    await state().saveTeachingInstructions({ type: "global" }, "PRIVATE-INSTRUCTION");
    expect(state().startSession({ lessonId: studyLesson, type: "study" }).ok).toBe(true);
    const { exchange } = await prepare(studyLesson, "continue");
    const snapshot = selectEducationData(state());
    const restored = parseEducationBackup(serializeEducationBackup(snapshot, start));
    expect(restored.activeSession?.status).toBe("paused");
    expect(getOpenExchange(restored, exchange.requestId, studyLesson, start).status).toBe("prepared");
    expect(restored.teachingInstructions.global).toBe("PRIVATE-INSTRUCTION");
    const json = serializeCurriculum(exportCurriculum(snapshot, {}, false, true), "json");
    expect(json).not.toMatch(/PRIVATE-INSTRUCTION|assistantExchanges|requestId/);
    const missing = parseEducationBackup(serializeEducationBackup({ ...snapshot, activeSession: null }, start));
    expect(missing.assistantExchanges[0].status).toBe("obsolete");
  });
});
