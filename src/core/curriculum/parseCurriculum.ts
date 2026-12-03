import {
  curriculumFormat, curriculumMaxBytes, curriculumMaxEntities, curriculumSchema, curriculumVersion,
} from "../../schemas/curriculumSchemas";

export function checkCurriculumSize(bytes: number) {
  if (bytes > curriculumMaxBytes) throw new Error(`Размер JSON превышает ${curriculumMaxBytes / 1024 / 1024} МБ.`);
}

export function validateCurriculum(value: unknown) {
  if (value && typeof value === "object") {
    if ("data" in value && "exportedAt" in value) {
      throw new Error("Это резервная копия. Для восстановления откройте настройки хранилища.");
    }
    if ("format" in value && value.format === curriculumFormat &&
        "schemaVersion" in value && value.schemaVersion !== 1 && value.schemaVersion !== curriculumVersion) {
      throw new Error(`Поле schemaVersion: поддерживаются версии 1 и ${curriculumVersion}.`);
    }
  }

  // Limit the number of records before Zod traverses the nested arrays.
  const children = ["subjects", "courses", "modules", "lessons", "resources"];
  let count = 0;
  function countEntities(parent: unknown, level: number) {
    const key = children[level];
    if (!key || !parent || typeof parent !== "object" || !Object.hasOwn(parent, key)) return;
    const items = (parent as Record<string, unknown>)[key];
    if (!Array.isArray(items)) return;
    count += items.length;
    if (count > curriculumMaxEntities) throw new Error(`Документ содержит более ${curriculumMaxEntities} записей.`);
    if (level < children.length - 1) items.forEach((item) => countEntities(item, level + 1));
  }
  countEntities(value, 0);

  const result = curriculumSchema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const path = issue.code === "unrecognized_keys" ? [...issue.path, issue.keys[0]] : issue.path;
  const field = path.join(".") || "корень документа";
  const message = issue.code === "unrecognized_keys" ? "Неизвестное поле."
    : field === "format" ? `Укажите формат "${curriculumFormat}".`
    : issue.code === "custom" || issue.code === "too_small" ? issue.message
    : "Проверьте тип или допустимое значение.";
  throw new Error(`Поле ${field}: ${message}`);
}

export function parseCurriculum(contents: string) {
  checkCurriculumSize(contents.length);
  checkCurriculumSize(new TextEncoder().encode(contents).length);
  const trimmed = contents.trim();
  const fenced = /^(`{3,}|~{3,})[ \t]*(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n\1[ \t]*$/i.exec(trimmed);
  let value: unknown;
  try {
    value = JSON.parse(fenced?.[2] ?? trimmed);
  } catch {
    throw new Error("Проверьте синтаксис JSON. Вставьте документ целиком, при необходимости в блоке кода JSON.");
  }
  return validateCurriculum(value);
}
