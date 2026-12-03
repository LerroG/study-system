import { describe, expect, it } from "vitest";
import { defaultPlannerSettings, emptyStudyData } from "../core/planner/defaults";
import { calculateStatistics } from "../core/statistics";
import { parseBackup, serializeBackup } from "../utils/backup";
import { migrateStudyData } from "./migrations";

const now = new Date(2026, 11, 3, 12);
const subject = { id: "math", title: "Математика", priority: "high", isActive: true };
const legacy = {
  subjects: [subject, { id: "art", title: "Искусство", priority: "low", isActive: false }],
  courses: [{ id: "opaque" }], lessonNotes: [{ markdown: "Будет в старом снимке" }],
  plannerSettings: { ...defaultPlannerSettings(), weeklySchedule: { ...defaultPlannerSettings().weeklySchedule, thursday: 44 } },
  dailyOverrides: { "2026-12-03": 39, "2026-12-02": 50 },
  dailyPlans: [{ date: "2026-12-02", limitMinutes: 50, tasks: [
    { id: "task", subjectId: "math", status: "completed", allocatedMinutes: 30 },
    { id: "unconfirmed", subjectId: "art", status: "completed", allocatedMinutes: 15 },
  ] }],
  studySessions: [
    { id: "manual", subjectId: "math", studyDate: "2026-12-02", durationSeconds: 750, source: "manual",
      startedAt: null, endedAt: null, plannedTaskId: "task", plannedMinutes: 30 },
    { id: "deleted", subjectId: "deleted-subject", subjectTitle: "Физика", studyDate: "2026-12-01", durationSeconds: 120,
      source: "manual", startedAt: null, endedAt: null },
  ],
};

describe("legacy migration", () => {
  it.each([1, 2, 3, 4, 5])("reads version %s in its original structure", (version) => {
    const data = version === 1 ? { subjects: legacy.subjects, courses: [] }
      : version === 2 ? { ...legacy, studySessions: undefined } : legacy;
    const copy = structuredClone(data);
    const converted = migrateStudyData(data, version, now);
    expect(data).toEqual(copy);
    expect(converted.subjects[0]).toMatchObject(subject);
    expect(converted.subjects[1]).toMatchObject({ id: "art", isActive: false });
    expect(converted.studySessions).toHaveLength(version > 2 ? 2 : 0);
    expect(converted).not.toHaveProperty("courses");
    expect(converted).not.toHaveProperty("lessonNotes");
    if (version > 1) {
      expect(converted.plannerSettings.weeklySchedule.thursday).toBe(44);
      expect(converted.todayOverride).toEqual({ date: "2026-12-03", minutes: 39 });
      expect(converted.dailyPlans[0].allocations.map((item) => item.plannedMinutes)).toEqual([30, 15]);
    }
    if (version > 2) {
      expect(converted.subjects[2]).toMatchObject({ title: "Физика", isActive: false, archivedAt: now.getTime() });
      expect(converted.studySessions.map((item) => item.durationSeconds)).toEqual([750, 120]);
    }
  });

  it("preserves previously reported days and total seconds when a timer crossed midnight", () => {
    const startedAt = Date.parse("2026-12-01T18:58:00Z");
    const endedAt = Date.parse("2026-12-01T19:01:00Z");
    const original = { id: "cross", subjectId: "math", studyDate: "2026-12-01", durationSeconds: 181,
      source: "timer", startedAt, endedAt, segments: [{ startedAt, endedAt }], timeZone: "Asia/Tashkent" };
    const upgraded = migrateStudyData({ ...legacy, studySessions: [original] }, 5, now);
    expect(upgraded.studySessions.map(({ studyDate, durationSeconds }) => [studyDate, durationSeconds]))
      .toEqual([["2026-12-01", 120], ["2026-12-02", 61]]);
    expect(new Set(upgraded.studySessions.map((item) => item.id)).size).toBe(2);
  });

  it("keeps the known part of an unfinished legacy timer on pause", () => {
    const startedAt = Date.parse("2026-12-03T01:00:00Z");
    const updatedAt = startedAt + 123_000;
    const result = migrateStudyData({ ...legacy, activeSession: {
      id: "active", subjectId: "math", startedAt, updatedAt, timeZone: "Asia/Tashkent",
      segments: [{ startedAt, endedAt: updatedAt }, { startedAt: updatedAt, endedAt: null }],
    } }, 5, now);
    expect(result.activeTimer).toMatchObject({ studyDate: "2026-12-03", elapsedMs: 123_000, runningSince: null });
  });

  it("restores a version 6 backup and freezes its running timer at export", () => {
    const data = emptyStudyData();
    const at = now.getTime();
    data.subjects = [{ ...subject, color: "#222211", priority: "high", createdAt: at, updatedAt: at }];
    data.activeTimer = { id: "active", subjectId: subject.id, studyDate: "2026-12-03", startedAt: at - 60_000,
      elapsedMs: 2_000, runningSince: at - 10_000 };
    const backup = parseBackup(serializeBackup(data, "dark", now), new Date(at + 60_000));
    expect(backup.theme).toBe("dark");
    expect(backup.data.activeTimer).toMatchObject({ elapsedMs: 12_000, runningSince: null });
    expect(backup.data.subjects).toEqual(data.subjects);
    expect(() => migrateStudyData({ ...data, subjects: [] }, 6)).toThrow();
    expect(() => migrateStudyData({}, 7)).toThrow("не поддерживается");
  });

  it("calculates history and an average including days without study", () => {
    const data = migrateStudyData(legacy, 5, now);
    const result = calculateStatistics(data, "2026-12-03", "week");
    expect(result.from).toBe("2026-11-30");
    expect(result.actualSeconds).toBe(870);
    expect(result.plannedSeconds).toBe(2700);
    expect(result.activeDays).toBe(2);
    expect(result.averageSeconds).toBe(218);
    expect(result.subjects[1].subject.title).toBe("Физика");
    expect(result.buckets.map(({ actualSeconds }) => actualSeconds)).toEqual([0, 120, 750, 0]);
  });
});
