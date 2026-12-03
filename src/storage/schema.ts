import { z } from "zod";
import { minutesPerDay } from "../core/planner/defaults";

export const idSchema = z.string().refine((value) => value.trim().length > 0);
export const dateSchema = z.iso.date();
export const instantSchema = z.number().int().min(0).max(253402300799999);
export const durationSchema = z.number().int().positive();
export const dailyLimitSchema = z.number().int().min(0).max(minutesPerDay);
export const prioritySchema = z.enum(["low", "medium", "high"]);
export const colorSchema = z.string().regex(/^#[a-f0-9]{6}$/i);
export const themeSchema = z.enum(["system", "light", "dark"]);

export const subjectSchema = z.strictObject({
  id: idSchema,
  title: idSchema,
  color: colorSchema,
  priority: prioritySchema,
  isActive: z.boolean(),
  createdAt: instantSchema,
  updatedAt: instantSchema,
  archivedAt: instantSchema.optional(),
}).refine((item) => item.archivedAt === undefined || !item.isActive);

export const weeklyScheduleSchema = z.strictObject({
  monday: dailyLimitSchema, tuesday: dailyLimitSchema, wednesday: dailyLimitSchema,
  thursday: dailyLimitSchema, friday: dailyLimitSchema, saturday: dailyLimitSchema, sunday: dailyLimitSchema,
});

export const plannerSettingsSchema = z.strictObject({
  weeklySchedule: weeklyScheduleSchema,
  maxSubjectsPerDay: z.number().int().positive(),
  minTaskMinutes: z.number().int().min(1).max(minutesPerDay),
  priorityWeights: z.strictObject({
    high: z.number().positive(), medium: z.number().positive(), low: z.number().positive(),
  }).refine(({ high, medium, low }) => high > medium && medium > low, {
    message: "Вес высокого приоритета должен быть больше среднего, а среднего — больше низкого.",
  }),
});

export const dailyPlanSchema = z.strictObject({
  id: idSchema,
  date: dateSchema,
  limitMinutes: dailyLimitSchema,
  allocations: z.array(z.strictObject({
    id: idSchema,
    subjectId: idSchema,
    plannedMinutes: durationSchema.max(minutesPerDay),
  })),
}).refine(({ allocations, limitMinutes }) =>
  allocations.reduce((minutes, row) => minutes + row.plannedMinutes, 0) <= limitMinutes);

export const studySessionSchema = z.strictObject({
  id: idSchema,
  subjectId: idSchema,
  studyDate: dateSchema,
  durationSeconds: durationSchema,
  source: z.enum(["timer", "manual"]),
  startedAt: instantSchema.nullable(),
  endedAt: instantSchema.nullable(),
}).refine(({ startedAt, endedAt }) => startedAt === null || endedAt === null || endedAt >= startedAt);

export const activeTimerSchema = z.strictObject({
  id: idSchema,
  subjectId: idSchema,
  studyDate: dateSchema,
  startedAt: instantSchema,
  elapsedMs: z.number().int().nonnegative(),
  runningSince: instantSchema.nullable(),
}).refine(({ startedAt, runningSince }) => runningSince === null || runningSince >= startedAt);

export const snapshotSchema = z.strictObject({
  subjects: z.array(subjectSchema),
  plannerSettings: plannerSettingsSchema,
  todayOverride: z.strictObject({ date: dateSchema, minutes: dailyLimitSchema }).nullable(),
  dailyPlans: z.array(dailyPlanSchema),
  studySessions: z.array(studySessionSchema),
  activeTimer: activeTimerSchema.nullable(),
}).superRefine(({ subjects, dailyPlans, studySessions, activeTimer }, context) => {
  const subjectIds = new Set(subjects.map((subject) => subject.id));
  const unique = (values: string[]) => new Set(values).size === values.length;
  const issue = (path: string, message: string) => context.addIssue({ code: "custom", path: [path], message });
  if (subjectIds.size !== subjects.length) issue("subjects", "Идентификатор направления повторяется.");
  if (!unique(dailyPlans.map((plan) => plan.date)) || !unique(dailyPlans.map((plan) => plan.id))) {
    issue("dailyPlans", "План на эту дату уже существует.");
  }
  if (dailyPlans.some(({ allocations }) => !unique(allocations.map((item) => item.id))
    || !unique(allocations.map((item) => item.subjectId)) || allocations.some((item) => !subjectIds.has(item.subjectId)))) {
    issue("dailyPlans", "Распределение содержит повтор или неизвестное направление.");
  }
  if (!unique(studySessions.map((item) => item.id)) || studySessions.some((item) => !subjectIds.has(item.subjectId))) {
    issue("studySessions", "В истории есть повтор или неизвестное направление.");
  }
  if (activeTimer && (!subjects.some((subject) => subject.id === activeTimer.subjectId && subject.archivedAt === undefined)
    || studySessions.some((item) => item.id === activeTimer.id))) {
    issue("activeTimer", "Таймер уже учтён или его направление недоступно.");
  }
});

export function describeDataError(error: unknown, fallback: string): string {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    const field = issue.path.length ? ` Поле ${issue.path.join(".")}.` : "";
    return `${fallback}${field} ${issue.code === "custom" ? issue.message : "Неверный тип или значение."}`;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}
