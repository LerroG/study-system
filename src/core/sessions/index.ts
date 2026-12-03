import type { ActiveTimer, StudySession } from "../../types";

export function elapsedMs(timer: ActiveTimer, now: number) {
  return timer.elapsedMs + (timer.runningSince === null ? 0 : Math.max(0, now - timer.runningSince));
}

export function pauseTimer(timer: ActiveTimer, now: number): ActiveTimer {
  return { ...timer, elapsedMs: elapsedMs(timer, now), runningSince: null };
}

export function completeTimer(timer: ActiveTimer, now: number, durationSeconds = Math.floor(elapsedMs(timer, now) / 1000)): StudySession {
  return {
    id: timer.id, subjectId: timer.subjectId, studyDate: timer.studyDate,
    source: "timer", durationSeconds, startedAt: timer.startedAt, endedAt: Math.max(now, timer.startedAt),
  };
}
