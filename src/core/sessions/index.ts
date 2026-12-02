import { getLocalDate } from "../planner/calendar";
import type { ActiveSession, StudySession, StudySessionStatus, StudyTimeSegment } from "./types";

const recoveryThresholdMs = 30 * 60 * 1000;

export function emptySessionData() {
  return { studySessions: [], activeSession: null, reviewRecords: [], reviewSchedules: [] };
}

export function getSessionDuration(segments: readonly StudyTimeSegment[], now: number) {
  return Math.floor(segments.reduce((total, segment) =>
    total + Math.max(0, (segment.endedAt ?? now) - segment.startedAt), 0) / 1000);
}

export function validSegments(segments: readonly StudyTimeSegment[], start: number, end: number, running: boolean) {
  if (!segments.length || segments[0].startedAt !== start) return false;
  let previous = start;
  for (const [index, segment] of segments.entries()) {
    if (segment.startedAt < previous || segment.startedAt > end) return false;
    if (segment.endedAt === null) return running && index === segments.length - 1;
    if (segment.endedAt < segment.startedAt || segment.endedAt > end) return false;
    previous = segment.endedAt;
  }
  return !running;
}

export function transitionSession(session: ActiveSession, status: StudySessionStatus, now: number): ActiveSession {
  if (session.status === status || session.status === "finishing") return session;
  const updatedAt = Math.max(now, session.updatedAt);
  const segments = status === "running"
    ? [...session.segments, { startedAt: updatedAt, endedAt: null }]
    : session.segments.map((segment) => segment.endedAt === null ? { ...segment, endedAt: updatedAt } : segment);
  return { ...session, status, updatedAt, segments };
}

export function flagRestoredSession(session: ActiveSession, now: number): ActiveSession {
  const open = session.segments.at(-1);
  if (open?.endedAt === null && now - open.startedAt >= recoveryThresholdMs && !session.needsTimeReview) {
    return { ...session, needsTimeReview: true };
  }
  return session;
}

export function pauseImportedSession(session: ActiveSession, exportedAt: number): ActiveSession {
  // A finishing draft also reopens paused after import.
  const resumable = session.status === "finishing" ? { ...session, status: "paused" as const } : session;
  return { ...transitionSession(resumable, "paused", exportedAt), needsTimeReview: true };
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

export function dateInTimeZone(epoch: number, timeZone: string): string {
  if (!timeZone) return getLocalDate(new Date(epoch));
  let formatter = dateFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    dateFormatters.set(timeZone, formatter);
  }
  const parts = formatter.formatToParts(epoch);
  const value = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${value("year")?.padStart(4, "0")}-${value("month")}-${value("day")}`;
}

function endOfDate(start: number, end: number, date: string, zone: string) {
  if (dateInTimeZone(end - 1, zone) === date) return end;
  let left = start + 1;
  let right = end;
  while (left < right) {
    const middle = left + Math.floor((right - left) / 2);
    if (dateInTimeZone(middle, zone) === date) left = middle + 1;
    else right = middle;
  }
  return left;
}

export function distributeStudyTime(session: StudySession): Record<string, number> {
  const zone = session.timeZone;
  if (!zone) return { [session.studyDate]: session.durationSeconds };
  const elapsedByDate = new Map<string, number>();
  let elapsed = 0;
  for (const { startedAt, endedAt } of session.segments) {
    if (endedAt === null) continue;
    for (let position = startedAt; position < endedAt;) {
      const date = dateInTimeZone(position, zone);
      const boundary = endOfDate(position, endedAt, date, zone);
      const slice = boundary - position;
      elapsedByDate.set(date, (elapsedByDate.get(date) ?? 0) + slice);
      elapsed += slice;
      position = boundary;
    }
  }
  if (!elapsed) return { [session.studyDate]: session.durationSeconds };

  // Allocate the confirmed seconds proportionally to raw elapsed time. Cumulative
  // rounding carries fractions forward and guarantees that the total stays exact.
  let cumulative = 0;
  let assigned = 0;
  return Object.fromEntries([...elapsedByDate].sort(([first], [second]) => first.localeCompare(second))
    .flatMap(([date, duration]): [string, number][] => {
    cumulative += duration;
    const target = Number(BigInt(session.durationSeconds) * BigInt(cumulative) / BigInt(elapsed));
    const seconds = target - assigned;
    assigned = target;
    return seconds > 0 ? [[date, seconds]] : [];
  }));
}

export function studyEntries(sessions: readonly StudySession[]) {
  return sessions.flatMap((session) => Object.entries(distributeStudyTime(session))
    .map(([date, seconds]) => ({ session, date, seconds })));
}

export function getSessionStatistics(entries: ReturnType<typeof studyEntries>) {
  const directions = new Map<string, { title: string; seconds: number }>();
  let studySeconds = 0;
  let reviewSeconds = 0;
  for (const { session, seconds } of entries) {
    if (session.type === "study") studySeconds += seconds;
    else reviewSeconds += seconds;
    const row = directions.get(session.subjectId) ?? { title: session.subjectTitle, seconds: 0 };
    row.seconds += seconds;
    directions.set(session.subjectId, row);
  }
  return {
    studySeconds, reviewSeconds, totalSeconds: studySeconds + reviewSeconds, directions,
    days: new Set(entries.map(({ date }) => date)).size,
    count: new Set(entries.map(({ session }) => session.id)).size,
  };
}
