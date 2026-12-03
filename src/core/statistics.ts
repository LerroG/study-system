import type { StudyData } from "../types";
import { plannedMinutes } from "./planner";
import { addDays, daysBetween, startOfWeek } from "./planner/calendar";

export type Period = "today" | "week" | "month" | "all";

export function calculateStatistics(data: StudyData, today: string, period: Period) {
  let from = today;
  if (period === "week") from = startOfWeek(today);
  if (period === "month") from = `${today.slice(0, 7)}-01`;
  if (period === "all") {
    for (const { studyDate } of data.studySessions) if (studyDate < from) from = studyDate;
    for (const { date } of data.dailyPlans) if (date < from) from = date;
  }
  const belongs = (date: string) => date >= from && date <= today;
  const sessions = data.studySessions.filter((item) => belongs(item.studyDate));
  const plans = data.dailyPlans.filter((item) => belongs(item.date));
  const calendarDays = daysBetween(from, today) + 1;
  const bucketDays = Math.ceil(calendarDays / 14);
  const buckets = Array.from({ length: Math.ceil(calendarDays / bucketDays) }, (_, index) => ({
    from: addDays(from, index * bucketDays), to: addDays(from, Math.min(calendarDays, (index + 1) * bucketDays) - 1),
    actualSeconds: 0, plannedSeconds: 0,
  }));
  const getBucket = (date: string) => buckets[Math.floor(daysBetween(from, date) / bucketDays)];
  const subjectSeconds = new Map<string, number>();
  const activeDates = new Set<string>();
  let actualSeconds = 0;
  let plannedSeconds = 0;
  for (const item of sessions) {
    activeDates.add(item.studyDate);
    actualSeconds += item.durationSeconds;
    getBucket(item.studyDate).actualSeconds += item.durationSeconds;
    subjectSeconds.set(item.subjectId, (subjectSeconds.get(item.subjectId) ?? 0) + item.durationSeconds);
  }
  for (const item of plans) {
    const seconds = plannedMinutes(item) * 60;
    plannedSeconds += seconds;
    getBucket(item.date).plannedSeconds += seconds;
  }

  const subjects = data.subjects.flatMap((subject) => {
    const seconds = subjectSeconds.get(subject.id) ?? 0;
    return seconds ? [{ subject, seconds, percent: seconds * 100 / actualSeconds }] : [];
  }).sort((first, second) => second.seconds - first.seconds);

  return { from, sessions, subjects, actualSeconds, plannedSeconds, buckets, activeDays: activeDates.size,
    averageSeconds: Math.round(actualSeconds / calendarDays) };
}
