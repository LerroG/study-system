import { emptyPlannerData } from "../core/planner/defaults";
import { emptySessionData } from "../core/sessions";
import { educationDataSchema, educationMaterialsSchema, educationVersion2Schema } from "../schemas/educationSchemas";
import type { EducationData } from "../types";

export const educationSchemaVersion = 3;

// Each entry upgrades a snapshot from the key's version to the next version.
const migrations: Partial<Record<number, (data: unknown) => unknown>> = {
  1: (data) => ({ ...educationMaterialsSchema.parse(data), ...emptyPlannerData() }),
  2: (data) => ({ ...educationVersion2Schema.parse(data), ...emptySessionData() }),
};

export function migrateEducationData(data: unknown, version: number): EducationData {
  if (!Number.isSafeInteger(version) || version < 1 || version > educationSchemaVersion) {
    throw new Error(`Версия данных ${version} не поддерживается. Текущая версия — ${educationSchemaVersion}.`);
  }

  let migrated = data;
  for (let currentVersion = version; currentVersion < educationSchemaVersion; currentVersion += 1) {
    const migration = migrations[currentVersion];
    if (!migration) throw new Error(`Отсутствует миграция с версии данных ${currentVersion}.`);
    migrated = migration(migrated);
  }
  return educationDataSchema.parse(migrated);
}
