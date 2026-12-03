import { z } from "zod";
import { plannerDataFields } from "./plannerSchemas";
import { sessionDataFields } from "./sessionSchemas";
import { dateInTimeZone } from "../core/sessions";
import { resolveStudyLesson } from "../core/sessions/targets";
import { checkLessonMaterials, lessonMaterialFields } from "./lessonMaterialSchemas";
import { assistantDataFields } from "./assistantSchemas";

const nonBlankString = z.string().refine((value) => value.trim().length > 0, "Значение не должно быть пустым");
const orderSchema = z.number().int().nonnegative();

export const prioritySchema = z.enum(["low", "medium", "high"]);
export const lessonStatusSchema = z.enum(["not_started", "in_progress", "completed"]);

export const subjectSchema = z.strictObject({
  id: nonBlankString,
  title: nonBlankString,
  description: z.string().optional(),
  priority: prioritySchema,
  isActive: z.boolean(),
});

export const courseSchema = z.strictObject({
  id: nonBlankString,
  subjectId: nonBlankString,
  title: nonBlankString,
  description: z.string().optional(),
});

export const moduleSchema = z.strictObject({
  id: nonBlankString,
  courseId: nonBlankString,
  title: nonBlankString,
  order: orderSchema,
});

export const lessonSchema = z.strictObject({
  id: nonBlankString,
  moduleId: nonBlankString,
  title: nonBlankString,
  description: z.string().optional(),
  order: orderSchema,
  estimatedMinutes: z.number().int().positive(),
  status: lessonStatusSchema,
});

type EntityGroup = "subjects" | "courses" | "modules" | "lessons";

function getUniqueIds(items: { id: string }[], group: EntityGroup, context: z.RefinementCtx) {
  const ids = new Set<string>();
  items.forEach(({ id }, index) => {
    if (ids.has(id)) {
      context.addIssue({ code: "custom", path: [group, index, "id"], message: "Идентификатор повторяется" });
    }
    ids.add(id);
  });
  return ids;
}

function checkOrderedChildren<K extends "courseId" | "moduleId">(
  items: (Record<K, string> & { order: number })[],
  group: "modules" | "lessons",
  parentKey: K,
  parentIds: Set<string>,
  context: z.RefinementCtx,
) {
  const siblings = new Map<string, { index: number; order: number }[]>();
  items.forEach((item, index) => {
    const parentId = item[parentKey];
    if (!parentIds.has(parentId)) {
      context.addIssue({ code: "custom", path: [group, index, parentKey], message: "Родительская запись не найдена" });
      return;
    }
    const ordered = siblings.get(parentId) ?? [];
    ordered.push({ order: item.order, index });
    siblings.set(parentId, ordered);
  });

  for (const groupItems of siblings.values()) {
    groupItems.sort((first, second) => first.order - second.order);
    groupItems.forEach(({ order, index }, expectedOrder) => {
      if (order !== expectedOrder) {
        context.addIssue({
          code: "custom",
          path: [group, index, "order"],
          message: "Порядок должен начинаться с нуля и идти без пропусков и повторов",
        });
      }
    });
  }
}

const educationMaterials = {
  subjects: z.array(subjectSchema),
  courses: z.array(courseSchema),
  modules: z.array(moduleSchema),
  lessons: z.array(lessonSchema),
};

function checkEducationMaterials({ subjects, courses, modules, lessons }: EducationMaterials, context: z.RefinementCtx) {
  const subjectIds = getUniqueIds(subjects, "subjects", context);
  const courseIds = getUniqueIds(courses, "courses", context);
  const moduleIds = getUniqueIds(modules, "modules", context);
  getUniqueIds(lessons, "lessons", context);

  courses.forEach(({ subjectId }, index) => {
    if (!subjectIds.has(subjectId)) {
      context.addIssue({ code: "custom", path: ["courses", index, "subjectId"], message: "Направление не найдено" });
    }
  });
  checkOrderedChildren(modules, "modules", "courseId", courseIds, context);
  checkOrderedChildren(lessons, "lessons", "moduleId", moduleIds, context);
}

export const educationMaterialsSchema = z.strictObject(educationMaterials).superRefine(checkEducationMaterials);
export const curriculumMaterialsSchema = z.strictObject({ ...educationMaterials, ...lessonMaterialFields })
  .superRefine(checkEducationMaterials).superRefine(checkLessonMaterials);
export const educationVersion2Schema = z.strictObject({ ...educationMaterials, ...plannerDataFields }).superRefine(checkEducationMaterials);
export const educationVersion3Schema = z.strictObject({ ...educationMaterials, ...plannerDataFields, ...sessionDataFields })
  .superRefine(checkEducationMaterials)
  .superRefine((data, context) => {
    function issue(path: (string | number)[], message: string) {
      context.addIssue({ code: "custom", path, message });
    }
    const sessions = new Map(data.studySessions.map((session) => [session.id, session]));
    const records = new Map(data.reviewRecords.map((record) => [record.id, record]));
    const schedules = new Set(data.reviewSchedules.map((schedule) => schedule.lessonId));
    const reviewDays = new Set(data.reviewRecords.map((record) => JSON.stringify([record.lessonId, record.date])));
    const plans = new Map(data.dailyPlans.map((plan) => [plan.date, new Map(plan.tasks.map((task) => [task.id, task]))]));
    if (sessions.size !== data.studySessions.length) issue(["studySessions"], "Идентификатор занятия повторяется.");
    if (records.size !== data.reviewRecords.length || reviewDays.size !== data.reviewRecords.length) {
      issue(["reviewRecords"], "Повторяется запись или оценка урока за один день.");
    }
    if (schedules.size !== data.reviewSchedules.length) issue(["reviewSchedules"], "Расписание урока повторяется.");
    for (const [index, schedule] of data.reviewSchedules.entries()) {
      if (!data.lessons.some(({ id, status }) => id === schedule.lessonId && status === "completed")) {
        issue(["reviewSchedules", index], "Расписание должно ссылаться на завершённый урок.");
      }
    }
    for (const [index, record] of data.reviewRecords.entries()) {
      const session = sessions.get(record.sessionId);
      if (session?.reviewRecordId !== record.id || session.lessonId !== record.lessonId || session.result !== record.grade) {
        issue(["reviewRecords", index], "Нет соответствующей сессии повторения.");
        continue;
      }
      if (record.date !== (session.endedAt === null ? session.studyDate : dateInTimeZone(session.endedAt, session.timeZone ?? ""))) {
        issue(["reviewRecords", index, "date"], "Дата оценки не совпадает с датой окончания повторения.");
      }
    }
    function checkTask(target: NonNullable<typeof data.activeSession> | (typeof data.studySessions)[number], path: (string | number)[]) {
      if (!target.plannedTaskId || !target.plannedDate) return;
      const task = plans.get(target.plannedDate)?.get(target.plannedTaskId);
      if (!task || task.lessonId !== target.lessonId || task.subjectId !== target.subjectId
        || (task.type === "review") !== (target.type === "review")
        || ("status" in target && task.status !== "pending")
        || ("result" in target && target.result !== "interrupted" && task.status !== "completed")) {
        issue(path, "Некорректная связь с заданием плана.");
      }
    }
    for (const [index, session] of data.studySessions.entries()) {
      if (session.reviewRecordId && records.get(session.reviewRecordId)?.sessionId !== session.id) {
        issue(["studySessions", index, "reviewRecordId"], "Нет соответствующей оценки повторения.");
      }
      checkTask(session, ["studySessions", index, "plannedTaskId"]);
    }
    const active = data.activeSession;
    if (active) {
      const target = resolveStudyLesson(data, active.lessonId);
      if (!target || !target.subject.isActive || target.subject.id !== active.subjectId || target.course.id !== active.courseId
        || target.module.id !== active.moduleId || sessions.has(active.id)
        || (active.type === "review" && target.lesson.status !== "completed")) {
        issue(["activeSession"], "Активная сессия ссылается на недоступный урок или повторяет сохранённое занятие.");
      }
      checkTask(active, ["activeSession", "plannedTaskId"]);
    }
  });

export const educationVersion4Schema = educationVersion3Schema.safeExtend(lessonMaterialFields).superRefine(checkLessonMaterials);
export const educationDataSchema = educationVersion4Schema.safeExtend(assistantDataFields).superRefine((data, context) => {
  const issue = (path: (number | string)[], message: string) => context.addIssue({ code: "custom", path, message });
  for (const group of ["subjects", "courses"] as const) {
    const ids = new Set(data[group].map(({ id }) => id));
    const seen = new Set<string>();
    for (const [index, instruction] of data.teachingInstructions[group].entries()) {
      if (!ids.has(instruction.id) || seen.has(instruction.id)) {
        issue(["teachingInstructions", group, index, "id"], "Ссылка на отсутствующую или повторяющуюся запись.");
      }
      seen.add(instruction.id);
    }
  }
  const requestIds = new Set<string>();
  const appliedSessions = new Set<string>();
  const sessions = new Map(data.studySessions.map((session) => [session.id, session]));
  for (const [index, exchange] of data.assistantExchanges.entries()) {
    if (requestIds.has(exchange.requestId)) issue(["assistantExchanges", index, "requestId"], "Идентификатор запроса повторяется.");
    requestIds.add(exchange.requestId);
    if (!exchange.appliedSessionId) continue;
    const session = sessions.get(exchange.appliedSessionId);
    if (!session || session.lessonId !== exchange.lessonId || (session.type === "review") !== (exchange.mode === "review")
      || (exchange.sessionId && exchange.sessionId !== session.id) || session.plannedTaskId !== exchange.plannedTaskId
      || session.plannedDate !== exchange.plannedDate || appliedSessions.has(session.id)) {
      issue(["assistantExchanges", index, "appliedSessionId"], "Нет соответствующего сохранённого занятия или результат уже связан с другим запросом.");
    }
    appliedSessions.add(exchange.appliedSessionId);
  }
});

export type Priority = z.infer<typeof prioritySchema>;
export type LessonStatus = z.infer<typeof lessonStatusSchema>;
export type Subject = z.infer<typeof subjectSchema>;
export type Course = z.infer<typeof courseSchema>;
export type Module = z.infer<typeof moduleSchema>;
export type Lesson = z.infer<typeof lessonSchema>;
export type EducationMaterials = z.infer<typeof educationMaterialsSchema>;
export type EducationData = z.infer<typeof educationDataSchema>;

export function describeDataError(error: unknown, fallback: string): string {
  if (error instanceof z.ZodError) {
    const issue = error.issues[0];
    const field = issue.path.length ? ` Поле ${issue.path.join(".")}.` : "";
    return `${fallback}${field} ${issue.code === "custom" ? issue.message : "Неверный тип или значение."}`;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}
