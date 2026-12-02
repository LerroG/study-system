import { getPendingLesson } from "../core/planner";
import { getLocalDate } from "../core/planner/calendar";
import { dateInTimeZone, transitionSession } from "../core/sessions";
import { isReviewDue, isReviewGrade, nextReviewSchedule } from "../core/sessions/reviews";
import { resolveStudyLesson } from "../core/sessions/targets";
import { describeDataError } from "../schemas/educationSchemas";
import { sessionOutcomeSchema, studySessionSchema } from "../schemas/sessionSchemas";
import type {
  ActiveSession, EducationData, Lesson, PlannedTask, ReviewRecord, SessionOutcome,
  SessionTarget, StudySession, StudySessionStatus, StudySessionType,
} from "../types";
import { cancelUnavailableTasks, ensureTodayPlans, getReviewContext, planUpdateTimestamp, replaceDailyPlan } from "./plannerState";

export const activeSessionError = "Сначала завершите или отмените активное занятие.";
type SessionResult = { ok: true } | { ok: false; error: string };
type Change = Partial<EducationData>;
export interface SessionSelection {
  lessonId: string;
  type: StudySessionType;
  plannedTaskId?: string;
}

export interface ManualSessionInput extends SessionSelection, SessionOutcome {
  id: string;
  studyDate: string;
}

function getTarget(data: EducationData, selection: SessionSelection, date: string): SessionTarget | undefined {
  const lessonTarget = resolveStudyLesson(data, selection.lessonId);
  if (!lessonTarget || !lessonTarget.subject.isActive) return;
  const { subject, course, module, lesson } = lessonTarget;
  const type = selection.type;
  if (type !== "study" && type !== "review") return;
  if (type === "review" && (lesson.status !== "completed" || !isReviewDue(lesson.id, date, data.reviewSchedules, data.reviewRecords))) return;
  const task = selection.plannedTaskId
    ? data.dailyPlans.find((plan) => plan.date === date)?.tasks.find(({ id }) => id === selection.plannedTaskId)
    : undefined;
  if (selection.plannedTaskId && (!task || task.status !== "pending" || task.lessonId !== lesson.id
    || (task.type === "review") !== (type === "review") || !getPendingLesson(task, data, getReviewContext(data, date)))) return;
  return {
    subjectId: subject.id, courseId: course.id, moduleId: module.id, lessonId: lesson.id,
    subjectTitle: subject.title, courseTitle: course.title, moduleTitle: module.title, lessonTitle: lesson.title, type,
    ...(task && { plannedTaskId: task.id, plannedDate: date, plannedMinutes: task.allocatedMinutes }),
  };
}

export function getReviewScheduleChanges(data: EducationData, lesson: Lesson, nextStatus: Lesson["status"], date: string) {
  if (lesson.status === nextStatus) return data.reviewSchedules;
  const schedules = data.reviewSchedules.filter(({ lessonId }) => lessonId !== lesson.id);
  return nextStatus === "completed" ? [...schedules, nextReviewSchedule(lesson.id, date)] : schedules;
}

function validateOutcome(type: StudySessionType, input: SessionOutcome) {
  const { durationSeconds, result, difficulty, notes } = input;
  const parsed = sessionOutcomeSchema.safeParse({ durationSeconds, result, difficulty, notes });
  if (!parsed.success) return "Укажите положительную длительность в целых секундах и сложность от 1 до 5.";
  if (result !== "interrupted" && (type === "review") !== isReviewGrade(result)) {
    return "Выберите результат, соответствующий виду занятия.";
  }
}

function recordSession(data: EducationData, session: StudySession, studyDay: string, now: Date): Change | string {
  const target = resolveStudyLesson(data, session.lessonId);
  if (!target?.subject.isActive) return "Учебные материалы больше недоступны.";
  const plan = session.plannedDate ? data.dailyPlans.find(({ date }) => date === session.plannedDate) : undefined;
  const task = plan?.tasks.find(({ id }) => id === session.plannedTaskId);
  if (session.plannedTaskId && (!task || task.status !== "pending")) return "Связанное задание больше не ожидает выполнения.";

  let { lessons, dailyPlans, reviewRecords, reviewSchedules } = data;
  if (isReviewGrade(session.result)) {
    if (target.lesson.status !== "completed"
      || !isReviewDue(session.lessonId, studyDay, reviewSchedules, reviewRecords)) return "Повторение сейчас недоступно или уже оценено за эту дату.";
    const record: ReviewRecord = { id: session.id, sessionId: session.id, lessonId: session.lessonId, date: studyDay, grade: session.result };
    session = { ...session, reviewRecordId: record.id };
    reviewRecords = [...reviewRecords, record];
    const previous = reviewSchedules.find(({ lessonId }) => lessonId === session.lessonId);
    reviewSchedules = [...reviewSchedules.filter(({ lessonId }) => lessonId !== session.lessonId),
      nextReviewSchedule(session.lessonId, studyDay, previous, record.grade)];
  } else if (session.type === "study" && session.result !== "interrupted" && target.lesson.status !== "completed") {
    const status = session.result === "lesson_completed" ? "completed" : "in_progress";
    reviewSchedules = getReviewScheduleChanges(data, target.lesson, status, studyDay);
    lessons = lessons.map((lesson) => lesson.id === session.lessonId ? { ...lesson, status } : lesson);
  }
  if (plan && task && session.result !== "interrupted") {
    const updatedAt = planUpdateTimestamp(plan, now);
    const completedTask: PlannedTask = { ...task, status: "completed", completedAt: updatedAt };
    dailyPlans = replaceDailyPlan(dailyPlans, { ...plan, updatedAt, tasks: plan.tasks.map((item) => item === task ? completedTask : item) });
  }
  const parsed = studySessionSchema.safeParse(session);
  if (!parsed.success) return describeDataError(parsed.error, "Некорректные данные занятия.");
  const studySessions = [...data.studySessions, parsed.data];
  const next = { ...data, studySessions, activeSession: null, dailyPlans, lessons, reviewRecords, reviewSchedules };
  const currentPlan = dailyPlans.find(({ date }) => date === getLocalDate(now));
  if (currentPlan) dailyPlans = replaceDailyPlan(dailyPlans, cancelUnavailableTasks(currentPlan, next, now));
  else dailyPlans = ensureTodayPlans(next, now);
  return { studySessions, activeSession: null, dailyPlans, lessons, reviewRecords, reviewSchedules };
}

export function createSessionActions(get: () => EducationData, set: (data: Change) => unknown, editingError: () => string | undefined) {
  function setStatus(id: string, status: StudySessionStatus): SessionResult {
    const error = editingError();
    if (error) return { ok: false, error };
    const { activeSession } = get();
    if (!activeSession || activeSession.id !== id) return { ok: false, error: "Активное занятие не найдено." };
    const next = transitionSession(activeSession, status, Date.now());
    if (next !== activeSession) set({ activeSession: next });
    return { ok: true };
  }

  return {
    startSession(selection: SessionSelection): SessionResult {
      const error = editingError();
      if (error) return { ok: false, error };
      const data = get();
      if (data.activeSession) return { ok: false, error: activeSessionError };
      const now = Date.now();
      const target = getTarget(data, selection, getLocalDate(new Date(now)));
      if (!target) return { ok: false, error: "Урок, задание или повторение больше недоступно." };
      const activeSession: ActiveSession = {
        ...target, id: crypto.randomUUID(), status: "running", startedAt: now, updatedAt: now,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, segments: [{ startedAt: now, endedAt: null }],
        notes: "", needsTimeReview: false,
      };
      set({ activeSession });
      return { ok: true };
    },
    pauseSession: (id: string) => setStatus(id, "paused"),
    resumeSession: (id: string) => setStatus(id, "running"),
    prepareSessionCompletion: (id: string) => setStatus(id, "finishing"),
    updateSessionNotes(id: string, notes: string): SessionResult {
      const error = editingError();
      if (error) return { ok: false, error };
      const { activeSession } = get();
      if (!activeSession || activeSession.id !== id) return { ok: false, error: "Активное занятие не найдено." };
      if (activeSession.notes !== notes) set({ activeSession: { ...activeSession, notes } });
      return { ok: true };
    },
    discardSession(id: string, confirmed: boolean): SessionResult {
      const error = editingError();
      if (error) return { ok: false, error };
      const { activeSession } = get();
      if (!activeSession) return { ok: true };
      if (!confirmed || activeSession.id !== id) return { ok: false, error: "Подтвердите отмену текущего занятия." };
      set({ activeSession: null });
      return { ok: true };
    },
    completeSession(id: string, outcome: SessionOutcome): SessionResult {
      const blocked = editingError();
      if (blocked) return { ok: false, error: blocked };
      const data = get();
      if (data.studySessions.some((session) => session.id === id)) return { ok: true };
      const active = data.activeSession;
      if (!active || active.id !== id || active.status !== "finishing") return { ok: false, error: "Сначала остановите таймер для подведения итогов." };
      const error = validateOutcome(active.type, outcome);
      if (error) return { ok: false, error };
      const { status: _status, updatedAt, needsTimeReview: _needsTimeReview, ...target } = active;
      const now = new Date();
      const session: StudySession = {
        ...target, ...outcome, source: "timer", studyDate: dateInTimeZone(active.startedAt, active.timeZone),
        endedAt: updatedAt, createdAt: Math.max(now.getTime(), updatedAt),
      };
      const change = recordSession(data, session, dateInTimeZone(updatedAt, active.timeZone), now);
      if (typeof change === "string") return { ok: false, error: change };
      set(change);
      return { ok: true };
    },
    createManualSession(input: ManualSessionInput): SessionResult {
      const blocked = editingError();
      if (blocked) return { ok: false, error: blocked };
      const data = get();
      if (data.studySessions.some(({ id }) => id === input.id)) return { ok: true };
      if (data.activeSession) return { ok: false, error: activeSessionError };
      const now = new Date();
      const today = getLocalDate(now);
      if (input.studyDate > today || (input.plannedTaskId && input.studyDate !== today)) {
        return { ok: false, error: "Выберите прошедшую или текущую дату. Привязка доступна для сегодняшнего задания." };
      }
      const target = getTarget(data, input, input.studyDate);
      if (!target) return { ok: false, error: "Урок, задание или повторение недоступно на выбранную дату." };
      const error = validateOutcome(target.type, input);
      if (error) return { ok: false, error };
      const { id, studyDate, durationSeconds, result, difficulty, notes } = input;
      const session: StudySession = {
        ...target, id, studyDate, durationSeconds, result, difficulty, notes, source: "manual",
        startedAt: null, endedAt: null, timeZone: null, segments: [], createdAt: now.getTime(),
      };
      const change = recordSession(data, session, studyDate, now);
      if (typeof change === "string") return { ok: false, error: change };
      set(change);
      return { ok: true };
    },
  };
}
