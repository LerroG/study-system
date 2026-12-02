import { describe, expect, it } from "vitest";
import type { ActiveSession, SessionTarget, StudySession } from "./types";
import {
  distributeStudyTime, flagRestoredSession, getSessionDuration, getSessionStatistics, pauseImportedSession,
  studyEntries, transitionSession, validSegments,
} from "./index";

const target: SessionTarget = {
  subjectId: "subject", courseId: "course", moduleId: "module", lessonId: "lesson", type: "study",
  subjectTitle: "Математика", courseTitle: "Программа", moduleTitle: "Блок", lessonTitle: "Урок",
};
const start = Date.parse("2026-12-01T18:59:00Z");
const active: ActiveSession = {
  ...target, id: "session", status: "running", startedAt: start, updatedAt: start, timeZone: "Asia/Tashkent",
  segments: [{ startedAt: start, endedAt: null }], notes: "", needsTimeReview: false,
};

describe("session timing", () => {
  it("closes and opens intervals without counting pauses or form time", () => {
    const paused = transitionSession(active, "paused", start + 2000);
    const resumed = transitionSession(paused, "running", start + 9000);
    expect(transitionSession(resumed, "running", start + 9500)).toBe(resumed);
    const pausedAgain = transitionSession(resumed, "paused", start + 11_500);
    const resumedAgain = transitionSession(pausedAgain, "running", start + 14_000);
    const final = transitionSession(resumedAgain, "finishing", start + 14_500);
    expect(getSessionDuration(final.segments, start + 60_000)).toBe(5);
    expect(transitionSession(final, "running", start + 80_000)).toBe(final);
    expect(validSegments(final.segments, start, final.updatedAt, false)).toBe(true);
    expect(validSegments([...final.segments, { startedAt: start, endedAt: start }], start, final.updatedAt, false)).toBe(false);
  });

  it("clamps a backwards system clock and flags long restored intervals", () => {
    expect(getSessionDuration(active.segments, start - 20_000)).toBe(0);
    const paused = transitionSession(active, "paused", start - 20_000);
    expect(paused.segments[0]).toEqual({ startedAt: start, endedAt: start });
    expect(flagRestoredSession(active, start + 60_000)).toBe(active);
    expect(flagRestoredSession(active, start + 31 * 60_000).needsTimeReview).toBe(true);
    const imported = pauseImportedSession(active, start + 120_000);
    expect(imported).toMatchObject({ status: "paused", needsTimeReview: true });
    expect(getSessionDuration(imported.segments, start + 86_400_000)).toBe(120);
  });

  it("splits corrected seconds across midnight while retaining raw intervals and integral totals", () => {
    const session: StudySession = {
      ...target, id: "timer", source: "timer", result: "studied", studyDate: "2026-12-01",
      timeZone: "Asia/Tashkent", startedAt: start, endedAt: start + 120_000,
      segments: [{ startedAt: start, endedAt: start + 120_000 }], durationSeconds: 91, createdAt: start + 120_000,
    };
    expect(distributeStudyTime(session)).toEqual({ "2026-12-01": 45, "2026-12-02": 46 });
    expect(session.segments[0].endedAt).toBe(start + 120_000);
    const manual: StudySession = {
      ...session, id: "manual", studyDate: "2026-12-02", source: "manual", result: "interrupted", type: "review",
      startedAt: null, endedAt: null, timeZone: null, segments: [], durationSeconds: 40,
    };
    expect(getSessionStatistics(studyEntries([session, manual]))).toMatchObject({
      totalSeconds: 131, studySeconds: 91, reviewSeconds: 40, count: 2, days: 2,
    });
  });

  it("uses real duration on a local day with a daylight-saving transition", () => {
    const startedAt = Date.parse("2026-03-08T05:00:00Z");
    const endedAt = Date.parse("2026-03-09T05:00:00Z");
    const session: StudySession = {
      ...target, id: "dst", source: "timer", result: "studied", studyDate: "2026-03-08", timeZone: "America/New_York",
      startedAt, endedAt, segments: [{ startedAt, endedAt }], durationSeconds: 86_400, createdAt: endedAt,
    };
    expect(distributeStudyTime(session)).toEqual({ "2026-03-08": 82_800, "2026-03-09": 3600 });
  });
});
