import type { DailyPlan, StudyData, StudySession } from "../../types";
import { daysBetween, getWeekday } from "./calendar";

export function getDailyLimit(data: StudyData, date: string) {
  return data.todayOverride?.date === date
    ? data.todayOverride.minutes
    : data.plannerSettings.weeklySchedule[getWeekday(date)];
}

export function plannedMinutes(plan: DailyPlan | undefined) {
  return plan?.allocations.reduce((sum, item) => sum + item.plannedMinutes, 0) ?? 0;
}

export function secondsBySubject(sessions: readonly StudySession[], from: string, to = from) {
  const seconds = new Map<string, number>();
  for (const session of sessions) {
    if (session.studyDate < from || session.studyDate > to) continue;
    seconds.set(session.subjectId, (seconds.get(session.subjectId) ?? 0) + session.durationSeconds);
  }
  return seconds;
}

export function generateDailyPlan(data: StudyData, date: string, previous?: DailyPlan): DailyPlan {
  const limitMinutes = getDailyLimit(data, date);
  const { maxSubjectsPerDay, minTaskMinutes, priorityWeights } = data.plannerSettings;
  const today = secondsBySubject(data.studySessions, date);
  const subjects = data.subjects.filter((subject) => subject.isActive && subject.archivedAt === undefined);
  const history = new Map(subjects.map(({ id }) => [id, { seconds: 0, lastDate: "" }]));
  for (const session of data.studySessions) {
    const item = history.get(session.subjectId);
    if (!item || session.studyDate > date) continue;
    if (session.studyDate > item.lastDate) item.lastDate = session.studyDate;
    if (daysBetween(session.studyDate, date) < 7) item.seconds += session.durationSeconds;
  }

  const candidates = subjects.map((subject) => {
    const item = history.get(subject.id)!;
    const age = item.lastDate ? daysBetween(item.lastDate, date) : Infinity;
    const weight = priorityWeights[subject.priority] / priorityWeights.high || Number.MIN_VALUE;
    // Seconds per unit of priority measure the shortfall from the proportional share.
    const score = item.seconds / weight - Math.min(age, 14) * limitMinutes * 3;
    return { id: subject.id, weight, score, lastDate: item.lastDate };
  }).sort((first, second) => {
    const scoreOrder = first.score < second.score ? -1 : Number(first.score > second.score);
    return scoreOrder
      || (first.lastDate < second.lastDate ? -1 : Number(first.lastDate > second.lastDate))
      || (first.id < second.id ? -1 : Number(first.id > second.id));
  });

  const allocations = new Map<string, number>();
  let available = Math.max(0, limitMinutes - Math.ceil([...today.values()].reduce((sum, value) => sum + value, 0) / 60));
  let retainedBudget = limitMinutes - available;
  if (previous && retainedBudget > 0) {
    const active = new Set(subjects.map(({ id }) => id));
    for (const item of previous.allocations) {
      if (!active.has(item.subjectId) || allocations.size >= maxSubjectsPerDay) continue;
      const retained = Math.min(item.plannedMinutes, Math.floor((today.get(item.subjectId) ?? 0) / 60), retainedBudget);
      if (retained > 0) {
        allocations.set(item.subjectId, retained);
        retainedBudget -= retained;
      }
    }
  }

  const fresh = candidates.filter(({ id }) => !allocations.has(id));
  // Treat the daily maximum as a cap. Prefer longer blocks when the budget is small.
  const preferredCount = available >= minTaskMinutes ? Math.max(1, Math.floor(available / (2 * minTaskMinutes))) : 0;
  let count = Math.min(fresh.length, maxSubjectsPerDay - allocations.size, preferredCount);
  if (available > 0 && !count && !allocations.size && fresh.length) count = 1;
  if (count) {
    const roundedMin = Math.ceil(minTaskMinutes / 5) * 5;
    const base = available >= count * roundedMin ? roundedMin : Math.min(available, minTaskMinutes);
    for (const { id } of fresh.slice(0, count)) allocations.set(id, base);
    available -= base * count;
  }

  const selected = candidates.filter(({ id }) => allocations.has(id));
  while (available > 0 && selected.length) {
    const step = Math.min(5, available);
    const ratio = (item: (typeof selected)[number]) => (allocations.get(item.id)! + step) / item.weight;
    const next = selected.reduce((best, item) => ratio(item) < ratio(best) ? item : best);
    allocations.set(next.id, allocations.get(next.id)! + step);
    available -= step;
  }

  return {
    id: date, date, limitMinutes,
    allocations: [...allocations].map(([subjectId, minutes]) =>
      ({ id: JSON.stringify([date, subjectId]), subjectId, plannedMinutes: minutes })),
  };
}
