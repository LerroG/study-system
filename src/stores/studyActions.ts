import { generateDailyPlan } from "../core/planner";
import { subjectColors } from "../core/planner/defaults";
import { completeTimer, pauseTimer } from "../core/sessions";
import { dailyLimitSchema, dateSchema, durationSchema, plannerSettingsSchema, subjectSchema } from "../storage/schema";
import type { DailyPlan, StudySession, Subject } from "../types";
import { updateStudyData } from "./studyStore";

type SubjectDetails = Pick<Subject, "title" | "color" | "priority">;
type TimeEntry = Pick<StudySession, "subjectId" | "studyDate" | "durationSeconds">;

function withPlan(plans: DailyPlan[], plan: DailyPlan) {
  return [...plans.filter((item) => item.date !== plan.date), plan];
}

export function ensureDailyPlan() {
  updateStudyData((data, _now, today) => {
    if (data.dailyPlans.some((plan) => plan.date === today) || !data.subjects.some((subject) => subject.isActive)) return;
    return { dailyPlans: [...data.dailyPlans, generateDailyPlan(data, today)] };
  });
}

export function recalculateToday(override?: number | null) {
  return updateStudyData((data, _now, today) => {
    if (override !== undefined && override !== null && !dailyLimitSchema.safeParse(override).success) {
      return "Укажите от 0 до 1440 целых минут.";
    }
    const todayOverride = override === undefined ? data.todayOverride : override === null ? null : { date: today, minutes: override };
    const previous = data.dailyPlans.find((plan) => plan.date === today);
    const plan = generateDailyPlan({ ...data, todayOverride }, today, previous);
    return { todayOverride, dailyPlans: withPlan(data.dailyPlans, plan) };
  });
}

export function savePlannerSettings(settings: unknown) {
  const parsed = plannerSettingsSchema.safeParse(settings);
  if (!parsed.success) return parsed.error.issues[0]?.path[0] === "priorityWeights"
    ? "Укажите положительные веса. Высокий должен быть больше среднего, а средний — больше низкого."
    : "Проверьте значения минут и максимальное количество направлений.";
  return updateStudyData(() => ({ plannerSettings: parsed.data }));
}

export function addSubject(title: string) {
  if (!title.trim()) return "Введите название направления.";
  return updateStudyData((data, now, today) => {
    const subject: Subject = { id: crypto.randomUUID(), title: title.trim(), color: subjectColors[data.subjects.length % subjectColors.length],
      priority: "medium", isActive: true, createdAt: now.getTime(), updatedAt: now.getTime() };
    const subjects = [...data.subjects, subject];
    const dailyPlans = data.dailyPlans.some((plan) => plan.date === today)
      ? data.dailyPlans : [...data.dailyPlans, generateDailyPlan({ ...data, subjects }, today)];
    return { subjects, dailyPlans };
  });
}

export function editSubject(id: string, details: SubjectDetails) {
  return updateStudyData((data, now) => {
    const subject = data.subjects.find((item) => item.id === id && item.archivedAt === undefined);
    if (!subject) return "Направление не найдено.";
    const parsed = subjectSchema.safeParse({ ...subject, ...details, title: details.title.trim(), updatedAt: now.getTime() });
    if (!parsed.success) return "Проверьте название, цвет и приоритет направления.";
    return { subjects: data.subjects.map((item) => item === subject ? parsed.data : item) };
  });
}

export function toggleSubject(id: string) {
  return updateStudyData((data, now, today) => {
    const subject = data.subjects.find((item) => item.id === id);
    if (!subject) return "Направление не найдено.";
    const { archivedAt, ...details } = subject;
    const changed = { ...details, isActive: archivedAt === undefined && !subject.isActive, updatedAt: now.getTime() };
    const subjects = data.subjects.map((item) => item === subject ? changed : item);
    if (changed.isActive && !data.dailyPlans.some((plan) => plan.date === today)) {
      return { subjects, dailyPlans: [...data.dailyPlans, generateDailyPlan({ ...data, subjects }, today)] };
    }
    return { subjects };
  });
}

export function hasSubjectHistory(id: string, sessions: StudySession[], plans: DailyPlan[]) {
  return sessions.some((item) => item.subjectId === id)
    || plans.some((plan) => plan.allocations.some((item) => item.subjectId === id));
}

export function deleteSubject(id: string) {
  return updateStudyData((data, now) => {
    if (data.activeTimer?.subjectId === id) return "Сначала завершите или отмените таймер этого направления.";
    const timestamp = now.getTime();
    if (hasSubjectHistory(id, data.studySessions, data.dailyPlans)) {
      return { subjects: data.subjects.map((item) => item.id === id
        ? { ...item, isActive: false, updatedAt: timestamp, archivedAt: timestamp } : item) };
    }
    return { subjects: data.subjects.filter((item) => item.id !== id) };
  });
}

export function startTimer(subjectId: string) {
  return updateStudyData((data, now, today) => {
    if (data.activeTimer) return "Таймер уже запущен.";
    if (!data.subjects.some((subject) => subject.id === subjectId && subject.archivedAt === undefined)) return "Выберите направление.";
    const startedAt = now.getTime();
    return { activeTimer: { id: crypto.randomUUID(), subjectId, studyDate: today, startedAt, runningSince: startedAt, elapsedMs: 0 } };
  });
}

export function toggleTimer(id: string) {
  return updateStudyData(({ activeTimer }, now) => {
    if (!activeTimer || activeTimer.id !== id) return;
    return { activeTimer: activeTimer.runningSince === null
      ? { ...activeTimer, runningSince: Math.max(now.getTime(), activeTimer.startedAt) }
      : pauseTimer(activeTimer, now.getTime()) };
  });
}

export function finishTimer(id: string, seconds?: number) {
  return updateStudyData(({ activeTimer, studySessions }, now) => {
    if (!activeTimer || activeTimer.id !== id) return;
    const session = completeTimer(activeTimer, now.getTime(), seconds);
    if (!durationSchema.safeParse(session.durationSeconds).success) return "Укажите длительность больше нуля.";
    return { activeTimer: null, studySessions: [...studySessions, session] };
  });
}

export function discardTimer(id: string) {
  return updateStudyData(({ activeTimer }) => activeTimer?.id === id ? { activeTimer: null } : undefined);
}

function validateEntry({ studyDate, durationSeconds }: TimeEntry, today: string) {
  if (!dateSchema.safeParse(studyDate).success || studyDate > today) return "Выберите текущую или прошедшую дату.";
  if (!durationSchema.safeParse(durationSeconds).success) return "Укажите длительность больше нуля.";
  return "";
}

export function addManualTime(subjectId: string, durationSeconds: number, studyDate: string) {
  return updateStudyData((data, _now, today) => {
    const entry = { subjectId, durationSeconds, studyDate };
    const error = validateEntry(entry, today);
    if (error) return error;
    if (!data.subjects.some((subject) => subject.id === subjectId && subject.archivedAt === undefined)) return "Выберите направление.";
    if (data.activeTimer?.subjectId === subjectId && (data.activeTimer.studyDate === studyDate || studyDate === today)) {
      return "Сначала завершите таймер этого направления.";
    }
    return { studySessions: [...data.studySessions, { ...entry, id: crypto.randomUUID(), source: "manual", startedAt: null, endedAt: null }] };
  });
}

export function confirmPlannedTime(subjectId: string, date: string, seconds: number) {
  return updateStudyData((data, _now, today) => {
    if (today !== date) return "Откройте план на сегодня.";
    if (data.activeTimer?.subjectId === subjectId) return "Сначала завершите таймер этого направления.";
    const plan = data.dailyPlans.find((item) => item.date === date);
    const allocation = plan?.allocations.find((item) => item.subjectId === subjectId);
    if (!allocation || !data.subjects.some((subject) => subject.id === subjectId && subject.isActive)) return "Направление недоступно в плане.";
    const logged = data.studySessions.reduce((sum, item) =>
      item.subjectId === subjectId && item.studyDate === date ? sum + item.durationSeconds : sum, 0);
    const remaining = allocation.plannedMinutes * 60 - logged;
    if (seconds <= 0 || remaining !== seconds) return "Оставшееся время изменилось. Проверьте длительность и подтвердите снова.";
    const session: StudySession = {
      id: crypto.randomUUID(), subjectId, studyDate: date,
      durationSeconds: seconds, source: "manual", startedAt: null, endedAt: null,
    };
    return { studySessions: [...data.studySessions, session] };
  });
}

export function editTime(id: string, entry: TimeEntry) {
  return updateStudyData((data, _now, today) => {
    const error = validateEntry(entry, today);
    if (error) return error;
    if (!data.subjects.some((subject) => subject.id === entry.subjectId)) return "Выберите направление.";
    return { studySessions: data.studySessions.map((item) => item.id === id ? { ...item, ...entry } : item) };
  });
}

export function deleteTime(id: string) {
  return updateStudyData(({ studySessions }) => ({ studySessions: studySessions.filter((item) => item.id !== id) }));
}
