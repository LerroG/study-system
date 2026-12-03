import { get, set } from "idb-keyval";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getLocalDate } from "../core/planner/calendar";
import { createDemoEducationData } from "../data/mockData";
import { educationDataSchema } from "../schemas/educationSchemas";
import { emptyAssistantData } from "../schemas/assistantSchemas";
import { emptyLessonMaterials, resourceInputSchema } from "../schemas/lessonMaterialSchemas";
import { readStoredEducationRecord } from "../storage/indexedDbStorage";
import { parseEducationBackup, selectEducationData, serializeEducationBackup } from "../utils/backup";
import { emptyEducationData, useEducationSession, useEducationStore } from "./educationStore";

vi.mock("idb-keyval", () => ({ createStore: vi.fn(), del: vi.fn(), get: vi.fn(), set: vi.fn() }));

const state = useEducationStore.getState;
const lessonId = "algebra-1";
const link = { title: "Учебный материал", url: "https://example.org/корейский", type: "documentation" as const };
let persisted: unknown;

beforeEach(async () => {
  vi.mocked(get).mockImplementation(async () => structuredClone(persisted));
  vi.mocked(set).mockReset().mockImplementation(async (_name, record) => { persisted = structuredClone(record); });
  useEducationSession.setState({ status: "ready", replacing: false });
  useEducationStore.setState(emptyEducationData());
  await state().replaceEducationData({ ...createDemoEducationData(), ...emptyLessonMaterials() });
  vi.mocked(set).mockClear();
});

describe("lesson materials", () => {
  it("creates, updates and clears Markdown without duplicates or changing the plan, lesson status or running timer", async () => {
    expect(state().startSession({ lessonId, type: "study" }).ok).toBe(true);
    const before = selectEducationData(state());
    expect(await state().saveLessonMarkdown(lessonId, "theory", "# Теория")).toEqual({ ok: true });
    const created = state().lessonContents[0];
    expect(await state().saveLessonMarkdown(lessonId, "practice", "Задача")).toEqual({ ok: true });
    expect(await state().saveLessonMarkdown(lessonId, "theory", "Новая теория")).toEqual({ ok: true });
    expect(state().lessonContents).toEqual([expect.objectContaining({
      lessonId, theory: "Новая теория", practice: "Задача", review: "", createdAt: created.createdAt,
    })]);
    expect(await state().saveLessonMarkdown(lessonId, "note", "한글")).toEqual({ ok: true });
    expect(await state().saveLessonMarkdown(lessonId, "note", "個人メモ")).toEqual({ ok: true });
    expect(state().lessonNotes).toEqual([expect.objectContaining({ lessonId, content: "個人メモ" })]);
    expect(state().activeSession).toBe(before.activeSession);
    expect(state().lessons).toBe(before.lessons);
    expect(state().dailyPlans).toBe(before.dailyPlans);
    expect(state().reviewSchedules).toBe(before.reviewSchedules);
    expect(await state().saveLessonMarkdown(lessonId, "theory", "")).toEqual({ ok: true });
    expect(state().lessonContents[0].practice).toBe("Задача");
    expect(await state().saveLessonMarkdown(lessonId, "practice", "")).toEqual({ ok: true });
    expect(await state().saveLessonMarkdown(lessonId, "note", " ")).toEqual({ ok: true });
    expect(state().lessonContents).toEqual([]);
    expect(state().lessonNotes).toEqual([]);
  });

  it("waits for the queued write, rejects concurrent edits and leaves the draft available for retry on failure", async () => {
    let fail!: (error: Error) => void;
    vi.mocked(set).mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { fail = reject; }));
    const pending = state().saveLessonMarkdown(lessonId, "theory", "Черновик");
    await vi.waitFor(() => expect(set).toHaveBeenCalledTimes(1));
    expect(state().lessonContents).toEqual([]);
    expect(await state().saveLessonMarkdown(lessonId, "note", "Другой черновик")).toMatchObject({ ok: false });
    fail(new Error("quota"));
    expect(await pending).toMatchObject({ ok: false, error: expect.stringContaining("IndexedDB") });
    expect(state().lessonContents).toEqual([]);
    expect(await state().saveLessonMarkdown(lessonId, "theory", "Черновик")).toEqual({ ok: true });
    expect(await readStoredEducationRecord()).toEqual({ version: 5, state: selectEducationData(state()) });
  });

  it("adds, changes and removes links for their owner only", async () => {
    expect(await state().saveLearningResource(lessonId, link)).toEqual({ ok: true });
    const [{ id, createdAt }] = state().learningResources;
    expect(await state().saveLearningResource(lessonId, { ...link, title: "Видео", type: "video" }, id)).toEqual({ ok: true });
    expect(state().learningResources).toEqual([expect.objectContaining({ id, lessonId, createdAt, title: "Видео", type: "video" })]);
    expect(await state().deleteLearningResource("algebra-2", id)).toMatchObject({ ok: false });
    expect(await state().deleteLearningResource(lessonId, id)).toEqual({ ok: true });
    expect(state().learningResources).toEqual([]);
    expect(await state().saveLearningResource("missing", link)).toMatchObject({ ok: false });
    expect(await state().saveLessonMarkdown("missing", "note", "x")).toMatchObject({ ok: false });
  });

  it.each(["javascript:alert(1)", "//example.org", "data:text/html,x", "file:///x", "https://", "https:///example.org", "https://x@y.org"])
    ("rejects unsupported or malformed resource URLs (%s)", (url) => {
      expect(resourceInputSchema.safeParse({ ...link, url }).success).toBe(false);
    });

  it("validates link ownership and uniqueness in backups and retains private data in the full backup", async () => {
    await state().saveLessonMarkdown(lessonId, "note", "Личное");
    await state().saveLessonMarkdown(lessonId, "theory", "Теория");
    await state().saveLearningResource(lessonId, { ...link, type: "chat" });
    const snapshot = selectEducationData(state());
    expect(parseEducationBackup(serializeEducationBackup(snapshot))).toEqual(snapshot);
    expect(educationDataSchema.safeParse({ ...snapshot, lessonNotes: [...snapshot.lessonNotes, ...snapshot.lessonNotes] }).success).toBe(false);
    expect(educationDataSchema.safeParse({ ...snapshot, lessonContents: [...snapshot.lessonContents, ...snapshot.lessonContents] }).success).toBe(false);
    expect(educationDataSchema.safeParse({
      ...snapshot, learningResources: [{ ...snapshot.learningResources[0], lessonId: "missing" }],
    }).success).toBe(false);
  });

  it("removes all related materials after confirmation and retains study sessions and review grades", async () => {
    expect(state().createManualSession({
      id: "review", type: "review", studyDate: getLocalDate(new Date()), lessonId, result: "good", durationSeconds: 90, notes: "Итог",
    }).ok).toBe(true);
    await state().saveLessonMarkdown(lessonId, "theory", "Теория");
    await state().saveLessonMarkdown(lessonId, "note", "Конспект");
    await state().saveLearningResource(lessonId, link);
    expect(state().deleteLesson(lessonId)).toMatchObject({ ok: false });
    expect(state().moveLesson(lessonId, "down")).toEqual({ ok: true });
    expect(state().lessonNotes[0].lessonId).toBe(lessonId);
    expect(state().deleteLesson(lessonId, true)).toEqual({ ok: true });
    const record = await readStoredEducationRecord() as { state: unknown };
    const restored = educationDataSchema.parse(record.state);
    expect(restored).toMatchObject(emptyLessonMaterials());
    expect(restored.studySessions[0]).toMatchObject({ lessonId, notes: "Итог" });
    expect(restored.reviewRecords[0]).toMatchObject({ lessonId, grade: "good" });
  });

  it("migrates storage version 3 and keeps recorded progress", async () => {
    expect(state().createManualSession({
      id: "review", type: "review", studyDate: getLocalDate(new Date()), lessonId, result: "easy", durationSeconds: 80,
    }).ok).toBe(true);
    await readStoredEducationRecord();
    const {
      lessonContents: _c, lessonNotes: _n, learningResources: _r,
      teachingInstructions: _i, assistantExchanges: _a, ...v3
    } = selectEducationData(state());
    persisted = { version: 3, state: v3 };
    await useEducationStore.persist.rehydrate();
    const expected = { ...v3, ...emptyLessonMaterials(), ...emptyAssistantData() };
    expect(selectEducationData(state())).toEqual(expected);
    expect(await readStoredEducationRecord()).toEqual({ version: 5, state: expected });
  });
});
