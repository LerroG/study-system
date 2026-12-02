import { calendarDate } from "../planner/calendar";
import type { ReviewGrade, ReviewRecord, ReviewSchedule, StudySessionResult } from "./types";

const multipliers = { again: 1, hard: 1.5, good: 2, easy: 3 };

export function isReviewGrade(result: StudySessionResult): result is ReviewGrade {
  return Object.hasOwn(multipliers, result);
}

function nextDate(date: string, days: number) {
  const next = calendarDate(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().split("T")[0];
}

export function isReviewDue(lessonId: string, date: string, schedules: readonly ReviewSchedule[], records: readonly ReviewRecord[]) {
  const schedule = schedules.find((item) => item.lessonId === lessonId);
  return (!schedule || schedule.dueDate <= date) && !records.some((record) => record.lessonId === lessonId && record.date === date);
}

export function nextReviewSchedule(lessonId: string, date: string, previous?: ReviewSchedule, grade?: ReviewGrade): ReviewSchedule {
  const intervalDays = !grade || grade === "again" ? 1 : Math.min(365, Math.ceil((previous?.intervalDays ?? 1) * multipliers[grade]));
  return { lessonId, intervalDays, dueDate: nextDate(date, intervalDays) };
}
