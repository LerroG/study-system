import { getLocalDate } from "../core/planner/calendar";
import type { StudySession } from "../types";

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

export function splitLegacySession(
  session: StudySession, segments: readonly { startedAt: number; endedAt: number | null }[], timeZone?: string | null,
): StudySession[] {
  if (!timeZone) return [session];
  const elapsedByDate = new Map<string, number>();
  let elapsed = 0;
  for (const { startedAt, endedAt } of segments) {
    if (endedAt === null) continue;
    for (let position = startedAt; position < endedAt;) {
      const date = dateInTimeZone(position, timeZone);
      const boundary = endOfDate(position, endedAt, date, timeZone);
      const slice = boundary - position;
      elapsedByDate.set(date, (elapsedByDate.get(date) ?? 0) + slice);
      elapsed += slice;
      position = boundary;
    }
  }
  if (elapsedByDate.size <= 1) {
    const date = elapsedByDate.keys().next().value;
    return [{ ...session, studyDate: date ?? session.studyDate }];
  }

  // Preserve the old daily figures and the exact total after duration corrections.
  let cumulative = 0;
  let assigned = 0;
  return [...elapsedByDate].sort(([first], [second]) => first.localeCompare(second))
    .flatMap(([studyDate, duration]) => {
      cumulative += duration;
      const target = Number(BigInt(session.durationSeconds) * BigInt(cumulative) / BigInt(elapsed));
      const durationSeconds = target - assigned;
      assigned = target;
      return durationSeconds > 0 ? [{ ...session, studyDate, durationSeconds }] : [];
    });
}
