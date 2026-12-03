import { emptyPlannerData } from "../core/planner/defaults";
import { emptySessionData } from "../core/sessions";
import { educationDataSchema, educationMaterialsSchema, educationVersion2Schema, educationVersion3Schema, educationVersion4Schema } from "../schemas/educationSchemas";
import { emptyAssistantData } from "../schemas/assistantSchemas";
import { emptyLessonMaterials } from "../schemas/lessonMaterialSchemas";
import type { EducationData } from "../types";

export const educationSchemaVersion = 5;

// Each entry upgrades a snapshot from the key's version to the next version.
const migrations: Partial<Record<number, (data: unknown) => unknown>> = {
  1: (data) => ({ ...educationMaterialsSchema.parse(data), ...emptyPlannerData() }),
  2: (data) => ({ ...educationVersion2Schema.parse(data), ...emptySessionData() }),
  3: (data) => ({ ...educationVersion3Schema.parse(data), ...emptyLessonMaterials() }),
  4: (data) => ({ ...educationVersion4Schema.parse(data), ...emptyAssistantData() }),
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
