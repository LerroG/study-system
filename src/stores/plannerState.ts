import { generateDailyPlan, getPendingLesson } from "../core/planner";
import { getLocalDate, getWeekday } from "../core/planner/calendar";
import type { DailyPlan, EducationData, EducationMaterials, PlannedTask } from "../types";

export function getReviewContext(data: EducationData, date: string) {
  return { date, schedules: data.reviewSchedules, records: data.reviewRecords, excludedLessonId: data.activeSession?.lessonId };
}

export function replaceDailyPlan(plans: DailyPlan[], plan: DailyPlan): DailyPlan[] {
  return plans.some(({ date }) => date === plan.date)
    ? plans.map((current) => current.date === plan.date ? plan : current)
    : [...plans, plan];
}

export function planUpdateTimestamp(plan: DailyPlan | undefined, now: Date): string {
  return plan && Date.parse(plan.updatedAt) > now.getTime() ? plan.updatedAt : now.toISOString();
}

export function cancelUnavailableTasks(plan: DailyPlan, data: EducationData, now: Date): DailyPlan {
  const tasks = plan.tasks.map((task): PlannedTask => task.status === "pending" &&
    !(data.activeSession?.plannedDate === plan.date && data.activeSession.plannedTaskId === task.id)
    && !getPendingLesson(task, data, getReviewContext(data, plan.date))
    ? { ...task, status: "cancelled" }
    : task);
  return tasks.some((task, index) => task !== plan.tasks[index])
    ? { ...plan, tasks, updatedAt: planUpdateTimestamp(plan, now) }
    : plan;
}

export function buildDailyPlan(data: EducationData, now: Date): DailyPlan {
  const date = getLocalDate(now);
  const oldPlan = data.dailyPlans.find((plan) => plan.date === date);
  const settings = data.plannerSettings;
  const limitMinutes = data.dailyOverrides[date] ?? settings.weeklySchedule[getWeekday(date)];
  const linked = new Set(data.studySessions.filter((session) => session.plannedDate === date).map((session) => session.plannedTaskId));
  if (data.activeSession?.plannedDate === date) linked.add(data.activeSession.plannedTaskId);
  const retainedTasks = oldPlan
    ? cancelUnavailableTasks(oldPlan, data, now).tasks.filter((task) => task.status !== "pending" || linked.has(task.id))
    : [];
  const newTasks = generateDailyPlan({
    materials: data, settings, date, limitMinutes, dailyPlans: data.dailyPlans, retainedTasks,
    studySessions: data.studySessions, reviews: getReviewContext(data, date), excludedLessonId: data.activeSession?.lessonId,
  });
  const timestamp = planUpdateTimestamp(oldPlan, now);
  return {
    date,
    limitMinutes,
    tasks: [...retainedTasks, ...newTasks.map((task) => ({ ...task, id: crypto.randomUUID() }))],
    createdAt: oldPlan?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
}

export function ensureTodayPlans(data: EducationData, now: Date): DailyPlan[] {
  const plan = data.dailyPlans.find(({ date }) => date === getLocalDate(now));
  const next = plan ? (data.activeSession ? plan : cancelUnavailableTasks(plan, data, now)) : buildDailyPlan(data, now);
  return next === plan ? data.dailyPlans : replaceDailyPlan(data.dailyPlans, next);
}

export function applyMaterialsChange(data: EducationData, changes: Partial<EducationMaterials & Pick<EducationData, "reviewSchedules">>, now: Date) {
  const plan = data.dailyPlans.find(({ date }) => date === getLocalDate(now));
  if (!plan) return changes;
  const next = cancelUnavailableTasks(plan, { ...data, ...changes }, now);
  return next === plan ? changes : { ...changes, dailyPlans: replaceDailyPlan(data.dailyPlans, next) };
}

export function regenerateToday(
  data: EducationData, changes: Partial<Pick<EducationData, "plannerSettings" | "dailyOverrides">>, now: Date,
) {
  if (data.activeSession) return changes;
  const plan = buildDailyPlan({ ...data, ...changes }, now);
  return { ...changes, dailyPlans: replaceDailyPlan(data.dailyPlans, plan) };
}
