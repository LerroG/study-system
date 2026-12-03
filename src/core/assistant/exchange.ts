import { getLocalDate } from "../planner/calendar";
import { getTarget, activeSessionError } from "../sessions/completion";
import { resolveStudyLesson } from "../sessions/targets";
import type { EducationData, StudySessionType } from "../../types";
import type { AssistantExchange, TeachingMode } from "../../types/assistant";
import { teachingModeSchema } from "../../schemas/assistantSchemas";

export const teachingModeLabels: Record<TeachingMode, string> = {
  study: "Изучение", continue: "Продолжение", review: "Повторение", practice: "Практика", test: "Итоговая проверка",
};

export function sessionTypeForMode(mode: TeachingMode): StudySessionType {
  return mode === "review" ? "review" : "study";
}

export const materialSections = ["theory", "practice", "review", "note"] as const;

export function getMaterialTexts(data: EducationData, lessonId: string) {
  const content = data.lessonContents.find((item) => item.lessonId === lessonId);
  const note = data.lessonNotes.find((item) => item.lessonId === lessonId);
  return { theory: content?.theory ?? "", practice: content?.practice ?? "", review: content?.review ?? "", note: note?.content ?? "" };
}

export function materialRevision(data: EducationData, lessonId: string) {
  const texts = getMaterialTexts(data, lessonId);
  // A compact change detector for local edits. It is not used to authenticate a request.
  return materialSections.map((key) => {
    const text = texts[key];
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return `${text.length}:${(hash >>> 0).toString(36)}`;
  }).join("/");
}

function latestSessionId(data: EducationData, lessonId: string) {
  return data.studySessions.findLast((session) => session.lessonId === lessonId)?.id;
}

function scheduleFor(data: EducationData, lessonId: string) {
  const schedule = data.reviewSchedules.find((item) => item.lessonId === lessonId);
  return schedule && { dueDate: schedule.dueDate, intervalDays: schedule.intervalDays };
}

export function findExchangeTask(data: EducationData, lessonId: string, mode: TeachingMode, date: string) {
  const type = sessionTypeForMode(mode);
  return data.dailyPlans.find((plan) => plan.date === date)?.tasks
    .find((task) => task.lessonId === lessonId && task.status === "pending" && (task.type === "review") === (type === "review"));
}

export function createExchange(data: EducationData, lessonId: string, mode: TeachingMode, requestId: string, now: Date, linkTask: boolean): AssistantExchange {
  teachingModeSchema.parse(mode);
  const target = resolveStudyLesson(data, lessonId);
  if (!target?.subject.isActive) throw new Error("Урок недоступен для занятия.");
  const date = getLocalDate(now);
  const type = sessionTypeForMode(mode);
  const active = data.activeSession;
  if (active && (active.lessonId !== lessonId || active.type !== type)) throw new Error(activeSessionError);
  const plannedTaskId = active ? active.plannedTaskId : linkTask ? findExchangeTask(data, lessonId, mode, date)?.id : undefined;
  if (!active && !getTarget(data, { lessonId, type, plannedTaskId }, date)) {
    throw new Error("Задание или повторение недоступно сегодня.");
  }
  return {
    requestId, lessonId, subjectId: target.subject.id, courseId: target.course.id, moduleId: target.module.id,
    mode, createdAt: now.toISOString(), status: "prepared", lessonStatus: target.lesson.status,
    plannedTaskId, plannedDate: plannedTaskId ? active?.plannedDate ?? date : undefined,
    sessionId: active?.id, previousSessionId: latestSessionId(data, lessonId),
    reviewSchedule: scheduleFor(data, lessonId),
    materialRevision: materialRevision(data, lessonId),
  };
}

function staleReason(data: EducationData, exchange: AssistantExchange, now: Date) {
  const target = resolveStudyLesson(data, exchange.lessonId);
  if (!target) return "Связанный урок удалён.";
  if (!target.subject.isActive || target.subject.id !== exchange.subjectId || target.course.id !== exchange.courseId
    || target.module.id !== exchange.moduleId) return "Урок больше недоступен в исходной программе.";
  if (exchange.sessionId && (data.activeSession?.id !== exchange.sessionId || data.activeSession.lessonId !== exchange.lessonId
    || data.activeSession.type !== sessionTypeForMode(exchange.mode) || data.activeSession.plannedTaskId !== exchange.plannedTaskId
    || data.activeSession.plannedDate !== exchange.plannedDate)) {
    return "Связанная сессия уже завершена или отменена.";
  }
  if (exchange.plannedTaskId) {
    const task = data.dailyPlans.find(({ date }) => date === exchange.plannedDate)?.tasks.find(({ id }) => id === exchange.plannedTaskId);
    if (!task || task.status !== "pending" || task.lessonId !== exchange.lessonId || task.subjectId !== exchange.subjectId
      || (task.type === "review") !== (exchange.mode === "review")) return "Связанное задание отменено, заменено или уже обработано.";
    if (!exchange.sessionId && exchange.plannedDate !== getLocalDate(now)) return "Срок связанного задания истёк.";
  }
  const schedule = scheduleFor(data, exchange.lessonId);
  if (schedule?.dueDate !== exchange.reviewSchedule?.dueDate || schedule?.intervalDays !== exchange.reviewSchedule?.intervalDays) {
    return "Расписание повторения изменилось после подготовки запроса.";
  }
  if (latestSessionId(data, exchange.lessonId) !== exchange.previousSessionId) return "По уроку уже записано новое занятие.";
  if (target.lesson.status !== exchange.lessonStatus) return "Статус урока изменился после подготовки запроса.";
}

export function getOpenExchange(data: EducationData, requestId: string, lessonId: string, now: Date): AssistantExchange {
  const exchange = data.assistantExchanges.find((item) => item.requestId === requestId);
  if (!exchange) throw new Error("Операция с таким requestId не найдена.");
  if (exchange.lessonId !== lessonId) throw new Error("Этот запрос относится к другому уроку.");
  if (exchange.status === "applied") throw new Error("Результат этого запроса уже применён.");
  if (exchange.status === "cancelled") throw new Error("Запрос отменён.");
  const stale = staleReason(data, exchange, now);
  if (stale || exchange.status === "obsolete") throw new Error(stale ?? "Запрос больше не актуален.");
  if (data.activeSession && data.activeSession.id !== exchange.sessionId) throw new Error(activeSessionError);
  return exchange;
}

export function reconcileExchanges(data: EducationData, now: Date, startedSession = false): EducationData["assistantExchanges"] {
  let changed = false;
  const rows = data.assistantExchanges.map((exchange): AssistantExchange => {
    if (exchange.status !== "prepared") return exchange;
    if (staleReason(data, exchange, now)) {
      changed = true;
      return { ...exchange, status: "obsolete" };
    }
    const active = data.activeSession;
    if (startedSession && active && !exchange.sessionId && exchange.lessonId === active.lessonId
      && sessionTypeForMode(exchange.mode) === active.type && (!exchange.plannedTaskId || exchange.plannedTaskId === active.plannedTaskId)) {
      changed = true;
      return { ...exchange, sessionId: active.id, plannedTaskId: active.plannedTaskId, plannedDate: active.plannedDate };
    }
    return exchange;
  });
  return changed ? rows : data.assistantExchanges;
}
