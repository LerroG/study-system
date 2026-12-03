import { getPendingLesson } from "../planner";
import { getLocalDate } from "../planner/calendar";
import { dateInTimeZone } from "./index";
import { isReviewDue, isReviewGrade, nextReviewSchedule } from "./reviews";
import { resolveStudyLesson } from "./targets";
import { describeDataError } from "../../schemas/educationSchemas";
import { sessionOutcomeSchema, studySessionSchema } from "../../schemas/sessionSchemas";
import type { EducationData, Lesson, PlannedTask, ReviewRecord, SessionOutcome, SessionTarget, StudySession, StudySessionType } from "../../types";
import { cancelUnavailableTasks, ensureTodayPlans, getReviewContext, planUpdateTimestamp, replaceDailyPlan } from "../planner/state";

export const activeSessionError = "Сначала завершите или отмените активное занятие.";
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

export function getTarget(data: EducationData, selection: SessionSelection, date: string): SessionTarget | undefined {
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
  const { durationSeconds, result, difficulty, notes, summary, coveredTopics, mistakes, nextSteps } = input;
  const parsed = sessionOutcomeSchema.safeParse({ durationSeconds, result, difficulty, notes, summary, coveredTopics, mistakes, nextSteps });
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

export function prepareTimerCompletion(data: EducationData, id: string, outcome: SessionOutcome, now: Date): Change | string {
  const active = data.activeSession;
  if (!active || active.id !== id || active.status !== "finishing") return "Сначала остановите таймер для подведения итогов.";
  const error = validateOutcome(active.type, outcome);
  if (error) return error;
  const { status: _status, updatedAt, needsTimeReview: _needsTimeReview, ...target } = active;
  const session: StudySession = {
    ...target, ...outcome, source: "timer", studyDate: dateInTimeZone(active.startedAt, active.timeZone),
    endedAt: updatedAt, createdAt: Math.max(now.getTime(), updatedAt),
  };
  return recordSession(data, session, dateInTimeZone(updatedAt, active.timeZone), now);
}

export function prepareManualCompletion(data: EducationData, input: ManualSessionInput, now: Date): Change | string {
  if (data.activeSession) return activeSessionError;
  const today = getLocalDate(now);
  if (input.studyDate > today || (input.plannedTaskId && input.studyDate !== today)) {
    return "Выберите прошедшую или текущую дату. Привязка доступна для сегодняшнего задания.";
  }
  const target = getTarget(data, input, input.studyDate);
  if (!target) return "Урок, задание или повторение недоступно на выбранную дату.";
  const error = validateOutcome(target.type, input);
  if (error) return error;
  const { id, studyDate, durationSeconds, result, difficulty, notes, summary, coveredTopics, mistakes, nextSteps } = input;
  return recordSession(data, {
    ...target, id, studyDate, durationSeconds, result, difficulty, notes, summary, coveredTopics, mistakes, nextSteps,
    source: "manual", startedAt: null, endedAt: null, timeZone: null, segments: [], createdAt: now.getTime(),
  }, studyDate, now);
}


