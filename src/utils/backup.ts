import { z } from "zod";
import { educationSchemaVersion, migrateEducationData } from "../storage/migrations";
import type { EducationData } from "../types";

const backupSchema = z.strictObject({
  schemaVersion: z.number().int(),
  exportedAt: z.iso.datetime({ offset: true }),
  data: z.unknown(),
});

export function getBackupFilename(date = new Date(), prefix = "study-system-backup"): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `${prefix}-${day}-${time}.json`;
}

export function serializeEducationBackup(data: EducationData, date = new Date()): string {
  const { subjects, courses, modules, lessons } = data;
  return JSON.stringify({
    schemaVersion: educationSchemaVersion,
    exportedAt: date.toISOString(),
    data: { subjects, courses, modules, lessons },
  }, null, 2);
}

export function parseEducationBackup(contents: string): EducationData {
  let record: unknown;
  try {
    record = JSON.parse(contents);
  } catch {
    throw new Error("Файл не содержит корректный JSON.");
  }

  const { schemaVersion, data } = backupSchema.parse(record);
  return migrateEducationData(data, schemaVersion);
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
