import { z } from "zod";
import { minutesPerDay } from "../core/planner/defaults";

const nonBlankString = z.string().refine((value) => value.trim().length > 0, "Значение не должно быть пустым");
const positiveInteger = z.number().int().positive();
const localDate = z.iso.date();
const timestamp = z.iso.datetime({ offset: true });

export const dailyLimitSchema = z.number().int().min(0).max(minutesPerDay);
export const priorityWeightsSchema = z.strictObject({
  high: z.number().positive(),
  medium: z.number().positive(),
  low: z.number().positive(),
}).refine(({ high, medium, low }) => high > medium && medium > low, {
  message: "Вес высокого приоритета должен быть больше среднего, а среднего — больше низкого.",
});

export const weeklyScheduleSchema = z.strictObject({
  monday: dailyLimitSchema,
  tuesday: dailyLimitSchema,
  wednesday: dailyLimitSchema,
  thursday: dailyLimitSchema,
  friday: dailyLimitSchema,
  saturday: dailyLimitSchema,
  sunday: dailyLimitSchema,
});

export const plannerSettingsSchema = z.strictObject({
  weeklySchedule: weeklyScheduleSchema,
  maxSubjectsPerDay: positiveInteger,
  minTaskMinutes: positiveInteger.max(minutesPerDay),
  priorityWeights: priorityWeightsSchema,
});

export const plannedTaskStatusSchema = z.enum(["pending", "completed", "skipped", "cancelled"]);
export const plannedTaskTypeSchema = z.enum(["study", "continue"]);
export const plannedTaskSchema = z.strictObject({
  id: nonBlankString,
  subjectId: nonBlankString,
  lessonId: nonBlankString,
  subjectTitle: nonBlankString,
  courseTitle: nonBlankString,
  lessonTitle: nonBlankString,
  allocatedMinutes: positiveInteger.max(minutesPerDay),
  status: plannedTaskStatusSchema,
  type: plannedTaskTypeSchema,
  reason: nonBlankString,
  completedAt: timestamp.nullable(),
}).refine((task) => (task.status === "completed") === (task.completedAt !== null), {
  path: ["completedAt"],
  message: "Дата выполнения обязательна только для выполненного задания.",
});

export const dailyPlanSchema = z.strictObject({
  date: localDate,
  limitMinutes: dailyLimitSchema,
  tasks: z.array(plannedTaskSchema),
  createdAt: timestamp,
  updatedAt: timestamp,
}).superRefine(({ limitMinutes, tasks, createdAt, updatedAt }, context) => {
  if (Date.parse(updatedAt) < Date.parse(createdAt)) {
    context.addIssue({ code: "custom", path: ["updatedAt"], message: "Обновление не может предшествовать созданию плана." });
  }
  const ids = new Set<string>();
  const lessons = new Set<string>();
  const scheduledSubjects = new Set<string>();
  let pending = 0;
  let completed = 0;
  tasks.forEach((task, index) => {
    if (ids.has(task.id)) {
      context.addIssue({ code: "custom", path: ["tasks", index, "id"], message: "Идентификатор задания повторяется." });
    }
    if (lessons.has(task.lessonId)) {
      context.addIssue({ code: "custom", path: ["tasks", index, "lessonId"], message: "Урок уже есть в плане." });
    }
    ids.add(task.id);
    lessons.add(task.lessonId);
    if (scheduledSubjects.has(task.subjectId)) {
      context.addIssue({ code: "custom", path: ["tasks", index, "subjectId"], message: "Для направления уже есть занятие." });
    }
    scheduledSubjects.add(task.subjectId);
    if (task.status === "pending") pending += task.allocatedMinutes;
    if (task.status === "completed") {
      completed += task.allocatedMinutes;
      const completion = Date.parse(task.completedAt ?? "");
      if (completion < Date.parse(createdAt) || completion > Date.parse(updatedAt)) {
        context.addIssue({ code: "custom", path: ["tasks", index, "completedAt"], message: "Выполнение должно быть в пределах жизни плана." });
      }
    }
  });
  if (pending > Math.max(0, limitMinutes - completed)) {
    context.addIssue({ code: "custom", path: ["tasks"], message: "Ожидающие задания превышают доступный остаток дня." });
  }
});

const dailyPlansSchema = z.array(dailyPlanSchema).superRefine((plans, context) => {
  const dates = new Set<string>();
  plans.forEach(({ date }, index) => {
    if (dates.has(date)) {
      context.addIssue({ code: "custom", path: [index, "date"], message: "На эту дату уже есть план." });
    }
    dates.add(date);
  });
});

export const plannerDataFields = {
  plannerSettings: plannerSettingsSchema,
  dailyOverrides: z.record(localDate, dailyLimitSchema),
  dailyPlans: dailyPlansSchema,
};

export type PlannerSettings = z.infer<typeof plannerSettingsSchema>;
export type PriorityWeights = z.infer<typeof priorityWeightsSchema>;
export type WeeklySchedule = z.infer<typeof weeklyScheduleSchema>;
export type DailyPlan = z.infer<typeof dailyPlanSchema>;
export type PlannedTask = z.infer<typeof plannedTaskSchema>;
export type PlannedTaskStatus = z.infer<typeof plannedTaskStatusSchema>;
export type PlannedTaskType = z.infer<typeof plannedTaskTypeSchema>;
export type PlannerData = {
  [Key in keyof typeof plannerDataFields]: z.infer<(typeof plannerDataFields)[Key]>;
};
