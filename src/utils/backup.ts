import { z } from "zod";
import { getLocalDate } from "../core/planner/calendar";
import { pauseTimer } from "../core/sessions";
import { migrateStudyData, studySchemaVersion } from "../storage/migrations";
import { themeSchema } from "../storage/schema";
import type { Theme } from "../types";
import { downloadText } from "./download";

const backupSchema = z.strictObject({
  schemaVersion: z.number().int(),
  exportedAt: z.iso.datetime({ offset: true }),
  data: z.unknown(),
  theme: themeSchema.optional(),
});

const maxBackupBytes = 128 * 1024 * 1024;

export function checkBackupSize(bytes: number) {
  if (bytes > maxBackupBytes) throw new Error("Размер резервной копии превышает 128 МБ.");
}

export function serializeBackup(data: unknown, theme: Theme, date = new Date(), schemaVersion = studySchemaVersion): string {
  return JSON.stringify({ schemaVersion, exportedAt: date.toISOString(), data, theme }, null, 2);
}

export function parseBackup(contents: string, now = new Date()) {
  checkBackupSize(contents.length);
  let record: unknown;
  try {
    record = JSON.parse(contents);
  } catch {
    throw new Error("Файл не содержит корректный JSON.");
  }
  const { schemaVersion, data, exportedAt, theme } = backupSchema.parse(record);
  const snapshot = migrateStudyData(data, schemaVersion, now);
  const activeTimer = snapshot.activeTimer ? pauseTimer(snapshot.activeTimer, Date.parse(exportedAt)) : null;
  return { data: { ...snapshot, activeTimer }, theme, version: schemaVersion };
}

export function downloadSnapshot(data: unknown, version: number, theme: Theme, legacy = false) {
  const now = new Date();
  const prefix = legacy ? "study-system-before-v6" : "study-system-backup";
  downloadText(serializeBackup(data, theme, now, version), `${prefix}-${getLocalDate(now)}.json`, "application/json");
}

export function downloadRecovery(record: unknown) {
  downloadText(JSON.stringify(record, null, 2), `study-system-recovery-${getLocalDate(new Date())}.json`, "application/json");
}
