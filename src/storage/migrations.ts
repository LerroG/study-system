import { z } from "zod";
import { getLocalDate } from "../core/planner/calendar";
import { emptyStudyData, subjectColors } from "../core/planner/defaults";
import type { ActiveTimer, DailyPlan, StudyData, StudySession, Subject } from "../types";
import { dailyLimitSchema, dateSchema, durationSchema, idSchema, instantSchema, plannerSettingsSchema, prioritySchema,
  snapshotSchema, studySessionSchema } from "./schema";
import { dateInTimeZone, splitLegacySession } from "./legacyTime";

export const studySchemaVersion = 6;
const reference = { subjectId: idSchema, subjectTitle: idSchema.optional() };
const segmentSchema = z.object({ startedAt: instantSchema, endedAt: instantSchema.nullable() });
const legacySessionSchema = z.object({
  ...studySessionSchema.shape,
  ...reference,
  segments: z.array(segmentSchema).default([]),
  timeZone: z.string().nullable().optional(),
});
const legacySnapshot = z.object({
  subjects: z.array(z.object({ id: idSchema, title: idSchema, priority: prioritySchema, isActive: z.boolean() })),
  plannerSettings: plannerSettingsSchema.optional(),
  dailyOverrides: z.record(dateSchema, dailyLimitSchema).default({}),
  dailyPlans: z.array(z.object({
    date: dateSchema, limitMinutes: dailyLimitSchema,
    tasks: z.array(z.object({ ...reference, allocatedMinutes: durationSchema })),
  })).default([]),
  studySessions: z.array(legacySessionSchema).default([]),
  activeSession: z.object({
    ...reference,
    id: idSchema,
    startedAt: instantSchema,
    updatedAt: instantSchema,
    timeZone: z.string(),
    segments: z.array(segmentSchema),
  }).nullish(),
});

export function migrateStudyData(data: unknown, version: number, now = new Date()): StudyData {
  if (version === studySchemaVersion) return snapshotSchema.parse(data);
  if (!Number.isInteger(version) || version < 1 || version >= studySchemaVersion) {
    throw new Error(`Версия данных ${version} не поддерживается.`);
  }

  const legacy = legacySnapshot.parse(data);
  const migrated = emptyStudyData();
  const today = getLocalDate(now);
  const migrationTime = now.getTime();
  const subjects = new Map<string, Subject>();
  for (const subject of legacy.subjects) {
    if (subjects.has(subject.id)) throw new Error("В старой копии повторяется идентификатор направления.");
    subjects.set(subject.id, { ...subject, color: subjectColors[subjects.size % subjectColors.length],
      createdAt: migrationTime, updatedAt: migrationTime });
  }

  function includeArchived({ subjectId, subjectTitle }: { subjectId: string; subjectTitle?: string }) {
    if (subjects.has(subjectId)) return;
    subjects.set(subjectId, {
      id: subjectId, title: subjectTitle ?? "Удалённое направление", color: subjectColors[subjects.size % subjectColors.length],
      priority: "medium", isActive: false, createdAt: migrationTime, updatedAt: migrationTime, archivedAt: migrationTime,
    });
  }

  const originalIds = new Set(legacy.studySessions.map(({ id }) => id));
  if (originalIds.size !== legacy.studySessions.length) throw new Error("В старой копии повторяется идентификатор занятия.");
  const studySessions: StudySession[] = [];
  for (const { id, subjectId, subjectTitle, studyDate, source, startedAt, endedAt, durationSeconds, segments, timeZone } of legacy.studySessions) {
    includeArchived({ subjectId, subjectTitle });
    const record = { id, subjectId, source, studyDate, startedAt, endedAt, durationSeconds };
    splitLegacySession(record, segments, timeZone).forEach((slice, index) => {
      if (index > 0) {
        let splitId = JSON.stringify([id, slice.studyDate]);
        while (originalIds.has(splitId)) splitId += ".";
        originalIds.add(splitId);
        slice.id = splitId;
      }
      studySessions.push(slice);
    });
  }

  const dailyPlans: DailyPlan[] = [];
  for (const plan of legacy.dailyPlans) {
    const minutesBySubject = new Map<string, number>();
    for (const task of plan.tasks) {
      minutesBySubject.set(task.subjectId, (minutesBySubject.get(task.subjectId) ?? 0) + task.allocatedMinutes);
    }
    if ([...minutesBySubject.values()].reduce((sum, minutes) => sum + minutes, 0) > plan.limitMinutes) continue;
    plan.tasks.forEach(includeArchived);
    dailyPlans.push({
      id: plan.date, date: plan.date, limitMinutes: plan.limitMinutes,
      allocations: [...minutesBySubject].map(([subjectId, plannedMinutes]) =>
        ({ id: JSON.stringify([plan.date, subjectId]), subjectId, plannedMinutes })),
    });
  }

  let activeTimer: ActiveTimer | null = null;
  const active = legacy.activeSession;
  const target = active && subjects.get(active.subjectId);
  if (active && target && target.archivedAt === undefined && !originalIds.has(active.id)) {
    // Open intervals from the old version have no confirmed elapsed time after the last update.
    const elapsed = active.segments.reduce((sum, segment) =>
      sum + Math.max(0, (segment.endedAt ?? active.updatedAt) - segment.startedAt), 0);
    activeTimer = { id: active.id, subjectId: active.subjectId, startedAt: active.startedAt, elapsedMs: elapsed,
      studyDate: dateInTimeZone(active.startedAt, active.timeZone), runningSince: null };
  }

  return snapshotSchema.parse({
    subjects: [...subjects.values()],
    plannerSettings: legacy.plannerSettings ?? migrated.plannerSettings,
    todayOverride: Object.hasOwn(legacy.dailyOverrides, today) ? { date: today, minutes: legacy.dailyOverrides[today] } : null,
    studySessions, dailyPlans, activeTimer,
  });
}
