import type { PlannedTask, StudySession } from "../../types";
import { studyEntries } from "../sessions";
import { daysBetween } from "./calendar";

function taskKey(date: string, id: string) {
  return JSON.stringify([date, id]);
}

export function getWorkloadEntries(plans: readonly { date: string; tasks: readonly PlannedTask[] }[], sessions: readonly StudySession[]) {
  const linkedSeconds = new Map<string, number>();
  for (const session of sessions) {
    if (!session.plannedDate || !session.plannedTaskId) continue;
    const key = taskKey(session.plannedDate, session.plannedTaskId);
    linkedSeconds.set(key, (linkedSeconds.get(key) ?? 0) + session.durationSeconds);
  }
  // Only old completed tasks lack a qualifying completion session.
  const estimates = plans.flatMap(({ date, tasks }) => tasks.filter((task) =>
    task.status === "completed" && !linkedSeconds.has(taskKey(date, task.id)))
    .map((task) => ({ date, subjectId: task.subjectId, seconds: task.allocatedMinutes * 60 })));
  const actual = studyEntries(sessions);
  return { estimates, actual, linkedSeconds };
}

export function getWeightedHistory(subjectId: string, date: string, workload: ReturnType<typeof getWorkloadEntries>) {
  let seconds = 0;
  let lastStudiedOn = "";
  function include(studyDate: string, duration: number) {
    if (studyDate > date || !duration) return;
    if (studyDate > lastStudiedOn) lastStudiedOn = studyDate;
    if (daysBetween(studyDate, date) < 7) seconds += duration;
  }
  for (const item of workload.actual) {
    if (item.session.subjectId === subjectId) include(item.date, item.seconds);
  }
  for (const item of workload.estimates) {
    if (item.subjectId === subjectId) include(item.date, item.seconds);
  }
  return { seconds, lastStudiedOn };
}

export function getPendingSeconds(date: string, task: PlannedTask, linkedSeconds: ReadonlyMap<string, number>) {
  return Math.max(0, task.allocatedMinutes * 60 - (linkedSeconds.get(taskKey(date, task.id)) ?? 0));
}

export function calculateDailyWorkload(
  plan: { date: string; limitMinutes: number; tasks: readonly PlannedTask[] },
  workload: ReturnType<typeof getWorkloadEntries>,
) {
  const actual = workload.actual.filter(({ date }) => date === plan.date);
  const actualSeconds = actual.reduce((sum, item) => sum + item.seconds, 0);
  const estimatedSeconds = workload.estimates.filter(({ date }) => date === plan.date).reduce((sum, item) => sum + item.seconds, 0);
  const pendingSeconds = plan.tasks.filter(({ status }) => status === "pending")
    .reduce((sum, task) => sum + getPendingSeconds(plan.date, task, workload.linkedSeconds), 0);
  const limitSeconds = plan.limitMinutes * 60;
  return {
    actual, actualSeconds, estimatedSeconds, pendingSeconds, limitSeconds,
    remainingSeconds: Math.max(0, limitSeconds - actualSeconds - estimatedSeconds - pendingSeconds),
    excessSeconds: Math.max(0, actualSeconds - limitSeconds),
  };
}
