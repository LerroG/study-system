import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { get, set } from "idb-keyval";
import { getLocalDate } from "../core/planner/calendar";
import { calculateDailyWorkload, getWeightedHistory, getWorkloadEntries } from "../core/planner/workload";
import { distributeStudyTime, getSessionDuration } from "../core/sessions";
import { createDemoEducationData } from "../data/mockData";
import { educationDataSchema } from "../schemas/educationSchemas";
import { readStoredEducationRecord, useEducationSaveStatus } from "../storage/indexedDbStorage";
import { parseEducationBackup, serializeEducationBackup } from "../utils/backup";
import { emptyEducationData, restoreEducationData, retryEducationSave, useEducationSession, useEducationStore } from "./educationStore";

vi.mock("idb-keyval", () => ({ createStore: vi.fn(), del: vi.fn(), get: vi.fn(), set: vi.fn() }));

const start = new Date(2026, 11, 1, 23, 59);
const date = getLocalDate(start);
const today = "2026-12-02";
const state = useEducationStore.getState;
const plan = (day = date) => state().dailyPlans.find((item) => item.date === day)!;
const math = () => plan().tasks[0];
let persisted: unknown;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(start);
  vi.stubGlobal("navigator", {});
  persisted = undefined;
  vi.mocked(get).mockReset().mockImplementation(async () => structuredClone(persisted));
  vi.mocked(set).mockReset().mockImplementation(async (_name, value) => { persisted = structuredClone(value); });
  useEducationSession.setState({ status: "ready", replacing: false, message: "" });
  useEducationStore.setState(emptyEducationData());
  await state().replaceEducationData(createDemoEducationData());
});

afterEach(async () => {
  await readStoredEducationRecord();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function startMath() {
  expect(state().startSession({ lessonId: math().lessonId, type: "study", plannedTaskId: math().id })).toEqual({ ok: true });
  return state().activeSession!.id;
}

function load(day = date) {
  return calculateDailyWorkload(plan(day), getWorkloadEntries(state().dailyPlans, state().studySessions));
}

describe("active study sessions", () => {
  it("allows one session and protects the linked lesson, task and hierarchy", () => {
    const id = startMath();
    const active = state().activeSession!;
    expect(active).toMatchObject({ id, status: "running", plannedDate: date, startedAt: start.getTime() });
    expect(state().startSession({ lessonId: active.lessonId, type: "study" }).ok).toBe(false);
    expect(state().deleteLesson(active.lessonId).ok).toBe(false);
    expect(state().deleteModule(active.moduleId).ok).toBe(false);
    expect(state().deleteCourse(active.courseId).ok).toBe(false);
    expect(state().deleteSubject(active.subjectId).ok).toBe(false);
    expect(state().toggleSubjectActive(active.subjectId).ok).toBe(false);
    expect(state().updateLessonStatus(active.lessonId, "completed").ok).toBe(false);
    expect(state().updatePlannedTask(date, math().id, "skipped").ok).toBe(false);
    expect(state().discardSession(id, false).ok).toBe(false);
    expect(state().discardSession(id, true).ok).toBe(true);
    expect(state().discardSession(id, true).ok).toBe(true);
    expect(state().studySessions).toEqual([]);
    expect(state().reviewSchedules).toEqual([]);
    expect(math().status).toBe("pending");
  });

  it("restores a running session and notes after hydration, and imports it paused at export time", async () => {
    const id = startMath();
    expect(state().updateSessionNotes(id, "Доделать пример").ok).toBe(true);
    const exportDate = new Date(start.getTime() + 20_000);
    const exported = serializeEducationBackup(state(), exportDate);
    await readStoredEducationRecord();

    vi.setSystemTime(start.getTime() + 60 * 60_000);
    useEducationSession.setState({ status: "loading" });
    await restoreEducationData();
    expect(state().activeSession).toMatchObject({ id, status: "running", notes: "Доделать пример", needsTimeReview: true });
    const imported = parseEducationBackup(exported);
    expect(imported.activeSession).toMatchObject({ id, status: "paused", updatedAt: exportDate.getTime() });
    expect(getSessionDuration(imported.activeSession!.segments, Date.now())).toBe(20);
    state().discardSession(id, true);
    expect(await state().replaceEducationData(imported)).toEqual({ ok: true });
    expect(state().activeSession).toMatchObject({ id, status: "paused" });
  });

  it("splits a session after midnight and completes only the original day's task", async () => {
    const id = startMath();
    vi.setSystemTime(new Date(2026, 11, 2, 0, 1));
    state().ensureDailyPlan();
    expect(plan(today).tasks.some((task) => task.lessonId === math().lessonId)).toBe(false);
    expect(state().recalculateTodayPlan().ok).toBe(false);
    state().setTodayLimit(15);
    expect(plan(today).limitMinutes).toBe(60);
    expect(state().prepareSessionCompletion(id).ok).toBe(true);
    const outcome = { durationSeconds: 90, result: "studied" as const, difficulty: 2 };
    expect(state().completeSession(id, outcome).ok).toBe(true);
    expect(state().completeSession(id, outcome).ok).toBe(true);
    const [session] = state().studySessions;
    expect(state().studySessions).toHaveLength(1);
    expect(distributeStudyTime(session)).toEqual({ [date]: 45, [today]: 45 });
    expect(session).toMatchObject({ plannedDate: date, durationSeconds: 90, difficulty: 2 });
    expect(math().status).toBe("completed");
    expect(state().lessons.find(({ id }) => id === session.lessonId)?.status).toBe("in_progress");
    expect(load(date)).toMatchObject({ estimatedSeconds: 0, actualSeconds: 45 });
    expect(state().recalculateTodayPlan().ok).toBe(true);
    expect(plan(today).limitMinutes).toBe(15);
  });
});

describe("sessions, planning, and reviews", () => {
  it("uses actual off-plan activity in subject selection", () => {
    const lessonId = math().lessonId;
    expect(state().createManualSession({
      id: "yesterday", lessonId, type: "study", result: "studied", studyDate: "2026-11-30", durationSeconds: 900,
    }).ok).toBe(true);
    state().updatePlannerSettings({ ...state().plannerSettings, maxSubjectsPerDay: 1 });
    expect(plan().tasks.map(({ subjectId }) => subjectId)).toEqual(["korean"]);
  });

  it("accounts for interrupted and off-plan study, preserves task links on recalculation, and blocks excess work", async () => {
    const task = math();
    const id = startMath();
    state().prepareSessionCompletion(id);
    expect(state().completeSession(id, { durationSeconds: 600, result: "interrupted" }).ok).toBe(true);
    expect(math().status).toBe("pending");
    expect(load()).toMatchObject({ pendingSeconds: 2400, actualSeconds: 600, estimatedSeconds: 0 });
    state().recalculateTodayPlan();
    expect(math().id).toBe(task.id);

    const offPlan = { id: "off-plan", lessonId: task.lessonId, type: "study" as const, studyDate: date,
      durationSeconds: 3601, result: "studied" as const, notes: "Вне плана" };
    expect(state().createManualSession(offPlan).ok).toBe(true);
    expect(state().createManualSession(offPlan).ok).toBe(true);
    state().recalculateTodayPlan();
    expect(state().studySessions).toHaveLength(2);
    expect(plan().tasks.map(({ id }) => id)).toEqual([task.id]);
    expect(load()).toMatchObject({ actualSeconds: 4201, pendingSeconds: 1200, excessSeconds: 601 });
    const history = getWeightedHistory(task.subjectId, date, getWorkloadEntries(state().dailyPlans, state().studySessions));
    expect(history.seconds).toBe(4201);
    expect(educationDataSchema.safeParse(stateSnapshot()).success).toBe(true);
  });

  it("completes a lesson, schedules a review, and commits the scheduled review grade with its session", async () => {
    const id = startMath();
    const lessonId = math().lessonId;
    state().prepareSessionCompletion(id);
    expect(state().completeSession(id, { durationSeconds: 200, result: "lesson_completed" }).ok).toBe(true);
    expect(state().startSession({ lessonId, type: "review" }).ok).toBe(false);
    expect(state().reviewSchedules).toEqual([{ lessonId, dueDate: today, intervalDays: 1 }]);

    vi.setSystemTime(new Date(2026, 11, 2, 10));
    state().ensureDailyPlan();
    const task = plan(today).tasks.find((item) => item.lessonId === lessonId)!;
    expect(task.type).toBe("review");
    expect(state().startSession({ lessonId, type: "review", plannedTaskId: task.id }).ok).toBe(true);
    const interrupted = state().activeSession!.id;
    state().prepareSessionCompletion(interrupted);
    expect(state().completeSession(interrupted, { durationSeconds: 120, result: "interrupted" }).ok).toBe(true);
    expect(state().reviewRecords).toHaveLength(0);
    expect(state().reviewSchedules[0].dueDate).toBe(today);
    const grade = { id: "review-manual", type: "review" as const, result: "good" as const, lessonId, plannedTaskId: task.id,
      studyDate: today, durationSeconds: 360 };
    expect(state().createManualSession(grade).ok).toBe(true);
    expect(state().createManualSession(grade).ok).toBe(true);
    expect(state().createManualSession({ ...grade, id: "another", plannedTaskId: undefined }).ok).toBe(false);
    expect(state().reviewSchedules[0]).toMatchObject({ dueDate: "2026-12-04", intervalDays: 2 });
    expect(state().reviewRecords).toEqual([{ id: grade.id, lessonId, sessionId: grade.id, date: today, grade: "good" }]);
    expect(plan(today).tasks.find(({ id }) => id === task.id)?.status).toBe("completed");
    expect(load(today)).toMatchObject({ actualSeconds: 480, estimatedSeconds: 0 });
    const persisted = await readStoredEducationRecord() as { state: unknown };
    expect(educationDataSchema.parse(persisted.state).studySessions.at(-1)).toMatchObject({
      reviewRecordId: grade.id, startedAt: null, endedAt: null, source: "manual",
    });
  });

  it("keeps snapshots and grades after deletion and retries a failed atomic write", async () => {
    const lessonId = "algebra-1";
    const input = { id: "review", lessonId, type: "review" as const, result: "hard" as const, studyDate: date, durationSeconds: 90 };
    vi.mocked(set).mockRejectedValueOnce(new Error("quota"));
    expect(state().createManualSession(input).ok).toBe(true);
    await readStoredEducationRecord();
    expect(useEducationSaveStatus.getState().status).toBe("error");
    expect(state().reviewRecords).toHaveLength(1);
    retryEducationSave();
    await readStoredEducationRecord();
    expect(useEducationSaveStatus.getState().status).toBe("saved");
    expect(state().deleteLesson(lessonId, true).ok).toBe(true);
    const restored = parseEducationBackup(serializeEducationBackup(state()));
    expect(restored.studySessions[0]).toMatchObject({ lessonTitle: "Дроби", reviewRecordId: input.id });
    expect(restored.reviewRecords).toHaveLength(1);
    expect(restored.reviewSchedules).toHaveLength(0);
  });

  it("accounts for v2 completions as estimates without inventing sessions", () => {
    const data = stateSnapshot();
    const task = data.dailyPlans[0].tasks[0];
    task.status = "completed";
    task.completedAt = data.dailyPlans[0].updatedAt;
    const {
      studySessions: _sessions, activeSession: _active, reviewRecords: _records, reviewSchedules: _schedules,
      lessonContents: _contents, lessonNotes: _notes, learningResources: _resources,
      teachingInstructions: _instructions, assistantExchanges: _exchanges, ...v2
    } = data;
    const migrated = parseEducationBackup(JSON.stringify({ schemaVersion: 2, exportedAt: start.toISOString(), data: v2 }));
    expect(migrated.studySessions).toEqual([]);
    expect(migrated.activeSession).toBeNull();
    expect(calculateDailyWorkload(migrated.dailyPlans[0], getWorkloadEntries(migrated.dailyPlans, migrated.studySessions)))
      .toMatchObject({ actualSeconds: 0, estimatedSeconds: task.allocatedMinutes * 60 });
  });
});

function stateSnapshot() {
  return parseEducationBackup(serializeEducationBackup(state()));
}
