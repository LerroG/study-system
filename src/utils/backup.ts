import { z } from "zod";
import { getLocalDate } from "../core/planner/calendar";
import { pauseImportedSession } from "../core/sessions";
import { educationSchemaVersion, migrateEducationData } from "../storage/migrations";
import type { EducationData } from "../types";

const backupSchema = z.strictObject({
  schemaVersion: z.number().int(),
  exportedAt: z.iso.datetime({ offset: true }),
  data: z.unknown(),
});

export function getBackupFilename(date = new Date(), prefix = "study-system-backup"): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = getLocalDate(date);
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `${prefix}-${day}-${time}.json`;
}

export function selectEducationData({
  subjects, courses, modules, lessons, plannerSettings, dailyOverrides, dailyPlans,
  studySessions, activeSession, reviewSchedules, reviewRecords,
}: EducationData): EducationData {
  return { subjects, courses, modules, lessons, plannerSettings, dailyOverrides, dailyPlans,
    studySessions, activeSession, reviewSchedules, reviewRecords };
}

export function serializeEducationBackup(data: EducationData, date = new Date()): string {
  return JSON.stringify({
    schemaVersion: educationSchemaVersion,
    exportedAt: date.toISOString(),
    data: selectEducationData(data),
  }, null, 2);
}

export function parseEducationBackup(contents: string): EducationData {
  let record: unknown;
  try {
    record = JSON.parse(contents);
  } catch {
    throw new Error("Файл не содержит корректный JSON.");
  }

  const { schemaVersion, data, exportedAt } = backupSchema.parse(record);
  const snapshot = migrateEducationData(data, schemaVersion);
  const activeSession = snapshot.activeSession
    ? pauseImportedSession(snapshot.activeSession, Date.parse(exportedAt))
    : null;
  return { ...snapshot, activeSession };
}

export function downloadJson(contents: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function downloadEducationBackup(data: EducationData): void {
  const date = new Date();
  downloadJson(serializeEducationBackup(data, date), getBackupFilename(date));
}
