import type { SessionOutcome, StudySessionResult, StudySessionStatus, StudySessionType } from "../types";

export const sessionTypeLabels: Record<StudySessionType, string> = { study: "Изучение", review: "Повторение" };
export const sessionStatusLabels: Record<StudySessionStatus, string> = { running: "Идёт занятие", paused: "Пауза", finishing: "Подведение итогов" };
export const sessionResultLabels: Record<StudySessionResult, string> = {
  studied: "Занятие выполнено, урок в процессе",
  lesson_completed: "Урок полностью завершён",
  interrupted: "Занятие прервано",
  again: "Снова", hard: "Трудно", good: "Хорошо", easy: "Легко",
};

export function formatStudyTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours && `${hours} ч`, minutes && `${minutes} мин`, (seconds % 60 || !seconds) ? `${seconds % 60} с` : ""]
    .filter(Boolean).join(" ");
}

export function formatSessionClock(seconds: number) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(":");
}

export function sessionUrl(lessonId: string, type: StudySessionType, manual = false, taskId?: string) {
  const params = new URLSearchParams({ lesson: lessonId, type });
  if (taskId) params.set("task", taskId);
  return `/session${manual ? "/manual" : ""}?${params}`;
}

export function readSessionOutcome(data: FormData): SessionOutcome {
  return {
    durationSeconds: Number(data.get("minutes")) * 60 + Number(data.get("seconds")),
    result: String(data.get("result")) as StudySessionResult,
    difficulty: data.get("difficulty") ? Number(data.get("difficulty")) : undefined,
    notes: String(data.get("notes") ?? "").trim(),
  };
}
