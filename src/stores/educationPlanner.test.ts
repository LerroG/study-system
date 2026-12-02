import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get, set } from "idb-keyval";
import { getLocalDate } from "../core/planner/calendar";
import { defaultPlannerSettings } from "../core/planner/defaults";
import { createDemoEducationData } from "../data/mockData";
import { educationDataSchema } from "../schemas/educationSchemas";
import { readStoredEducationRecord } from "../storage/indexedDbStorage";
import { parseEducationBackup, serializeEducationBackup } from "../utils/backup";
import { emptyEducationData, restoreEducationData, useEducationSession, useEducationStore } from "./educationStore";

vi.mock("idb-keyval", () => ({
  createStore: vi.fn(), del: vi.fn(), get: vi.fn(), set: vi.fn(),
}));

const localDay = new Date(2026, 11, 1, 23, 59);
const today = getLocalDate(localDay);
const demo = createDemoEducationData;
const state = useEducationStore.getState;
const planFor = (date = today) => state().dailyPlans.find((plan) => plan.date === date)!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(localDay);
  vi.stubGlobal("navigator", {});
  useEducationSession.setState({ status: "ready", replacing: false, message: "" });
  let record: unknown;
  vi.mocked(get).mockReset().mockImplementation(async () => structuredClone(record));
  vi.mocked(set).mockReset().mockImplementation(async (_key, value) => {
    record = structuredClone(value);
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("planner persistence and actions", () => {
  it("hydrates and migrates IndexedDB v1, creates today only once and reuses the saved plan", async () => {
    const { subjects, courses, modules, lessons } = demo();
    vi.mocked(get).mockResolvedValueOnce({ version: 1, state: { subjects, courses, modules, lessons } });
    useEducationSession.setState({ status: "loading" });
    await restoreEducationData();
    const persisted = await readStoredEducationRecord();
    expect(persisted).toMatchObject({ version: 3, state: { plannerSettings: defaultPlannerSettings(), dailyOverrides: {} } });
    expect(state().dailyPlans).toHaveLength(1);
    expect(planFor().tasks).toHaveLength(2);
    const original = structuredClone(planFor());
    useEducationSession.setState({ status: "loading" });
    await restoreEducationData();
    expect(planFor()).toEqual(original);
    state().ensureDailyPlan();
    expect(state().dailyPlans).toHaveLength(1);
  });

  it("commits each completion and corresponding lesson together and ignores repeated completion", async () => {
    await state().replaceEducationData(demo());
    const [math, korean] = planFor().tasks;
    vi.mocked(set).mockClear();

    expect(state().updatePlannedTask(today, math.id, "complete_task", 1800)).toEqual({ ok: true });
    expect(state().updatePlannedTask(today, math.id, "complete_lesson", 1800)).toEqual({ ok: true });
    expect(state().updatePlannedTask(today, korean.id, "complete_lesson", 1200)).toEqual({ ok: true });
    await readStoredEducationRecord();
    expect(set).toHaveBeenCalledTimes(2);
    const snapshots = vi.mocked(set).mock.calls.map(([, value]) => educationDataSchema.parse(value.state));
    for (const [index, snapshot] of snapshots.entries()) {
      expect(snapshot.lessons.find(({ id }) => id === math.lessonId)?.status).toBe("in_progress");
      expect(snapshot.lessons.find(({ id }) => id === korean.lessonId)?.status).toBe(index ? "completed" : "not_started");
      expect(snapshot.dailyPlans[0].tasks.map(({ status }) => status)).toEqual(["completed", index ? "completed" : "pending"]);
      expect(snapshot.dailyPlans[0].tasks[0].completedAt).toBe(localDay.toISOString());
    }
  });

  it("replaces pending tasks, retains completed tasks, and allows a limit below completed load", async () => {
    await state().replaceEducationData(demo());
    const [math, korean] = planFor().tasks;
    state().updatePlannedTask(today, math.id, "complete_lesson", 1800);
    state().setTodayLimit(45);
    expect(planFor().tasks[0]).toMatchObject({ id: math.id, status: "completed", allocatedMinutes: 30 });
    expect(planFor().tasks[1]).toMatchObject({ lessonId: korean.lessonId, status: "pending", allocatedMinutes: 15 });
    expect(planFor().tasks[1].id).not.toBe(korean.id);
    expect(state().plannerSettings.weeklySchedule.tuesday).toBe(60);
    state().setTodayLimit(5);
    state().recalculateTodayPlan();
    expect(planFor()).toMatchObject({ limitMinutes: 5, tasks: [{ id: math.id, status: "completed" }] });
    expect(state().dailyOverrides).toEqual({ [today]: 5 });
    state().setTodayLimit(null);
    expect(planFor().limitMinutes).toBe(60);
    expect(state().dailyOverrides).toEqual({});
    expect(planFor().tasks.map(({ lessonId }) => lessonId)).toEqual([math.lessonId, korean.lessonId]);
    await readStoredEducationRecord();
  });

  it("keeps skipped and manually cancelled lessons out of recalculation without editing lesson status", async () => {
    const data = demo();
    await state().replaceEducationData(data);
    const [math, korean] = planFor().tasks;
    state().updatePlannedTask(today, math.id, "skipped");
    state().updatePlannedTask(today, korean.id, "cancelled");
    state().recalculateTodayPlan();
    expect(planFor().tasks.map(({ id, status }) => [id, status])).toEqual([[math.id, "skipped"], [korean.id, "cancelled"]]);
    expect(state().lessons).toEqual(data.lessons);
    await readStoredEducationRecord();
  });

  it.each(["deleted", "lesson completed", "inactive subject"])("cancels unavailable pending work when %s", async (cause) => {
    await state().replaceEducationData(demo());
    const [math, korean] = planFor().tasks;
    state().updatePlannedTask(today, math.id, "complete_task", 1000);
    if (cause === "deleted") state().deleteLesson(korean.lessonId);
    if (cause === "lesson completed") state().updateLessonStatus(korean.lessonId, "completed");
    if (cause === "inactive subject") state().toggleSubjectActive(korean.subjectId);
    expect(planFor().tasks).toEqual([
      { ...math, status: "completed", completedAt: localDay.toISOString() },
      { ...korean, status: "cancelled" },
    ]);
    await readStoredEducationRecord();
  });

  it("preserves task snapshots after renaming and deletion and round-trips the complete backup", async () => {
    await state().replaceEducationData(demo());
    const [math] = planFor().tasks;
    state().updatePlannedTask(today, math.id, "complete_lesson", 1800);
    state().updateSubject(math.subjectId, { title: "Другое название", priority: "medium", description: "" });
    state().deleteLesson(math.lessonId);
    const backup = parseEducationBackup(serializeEducationBackup(state(), localDay));
    expect(backup.dailyPlans[0].tasks[0]).toEqual({ ...math, status: "completed", completedAt: localDay.toISOString() });
    expect(backup.lessons.some(({ id }) => id === math.lessonId)).toBe(false);
    expect(backup.subjects.find(({ id }) => id === math.subjectId)?.title).toBe("Другое название");
    await readStoredEducationRecord();
  });

  it("opens the next local day with its own limit and keeps unfinished history unchanged", async () => {
    await state().replaceEducationData(demo());
    state().setTodayLimit(12);
    const yesterday = structuredClone(planFor());
    const now = new Date(2026, 11, 2, 0, 0);
    vi.setSystemTime(now);
    state().ensureDailyPlan();
    state().ensureDailyPlan();
    expect(state().dailyPlans).toHaveLength(2);
    expect(planFor()).toEqual(yesterday);
    expect(planFor(getLocalDate(now)).limitMinutes).toBe(60);
    expect(state().updatePlannedTask(today, yesterday.tasks[0].id, "complete_lesson").ok).toBe(false);
    await readStoredEducationRecord();
  });

  it("validates settings and resets both schedule and planning history when clearing storage", async () => {
    await state().replaceEducationData(demo());
    const settings = defaultPlannerSettings();
    expect(state().updatePlannerSettings({ ...settings, priorityWeights: { high: 3, medium: 3, low: 0 } }).ok).toBe(false);
    expect(state().setTodayLimit(1.5).ok).toBe(false);
    expect(state().updatePlannerSettings({ ...settings, weeklySchedule: { ...settings.weeklySchedule, tuesday: 0 } }).ok).toBe(true);
    expect(planFor()).toMatchObject({ limitMinutes: 0, tasks: [] });
    expect(state().resetPlannerSettings().ok).toBe(true);
    expect(planFor().limitMinutes).toBe(60);
    state().setTodayLimit(11);
    vi.setSystemTime(new Date(2026, 11, 2, 12));
    state().ensureDailyPlan();
    await state().replaceEducationData(emptyEducationData());
    expect(state().dailyPlans).toHaveLength(1);
    expect(state().dailyPlans[0]).toMatchObject({ date: "2026-12-02", tasks: [] });
    expect(state().dailyOverrides).toEqual({});
    expect(state().plannerSettings).toEqual(settings);
  });
});
