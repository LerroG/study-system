import {
  defaultCurriculumPriority, defaultCurriculumStatus,
} from "../../schemas/curriculumSchemas";
import { educationMaterialsSchema } from "../../schemas/educationSchemas";
import type { EducationMaterials } from "../../types";
import type { CurriculumImportOptions } from "../../types/curriculum";
import { detectConflicts } from "./detectConflicts";
import { validateCurriculum } from "./parseCurriculum";

export function prepareImport(
  document: unknown,
  existing: EducationMaterials,
  options: CurriculumImportOptions,
  expectedPreview: string,
  createId: () => string = () => crypto.randomUUID(),
) {
  const curriculum = validateCurriculum(document);
  const resolutions = detectConflicts(curriculum, existing, options);
  if (JSON.stringify(resolutions) !== expectedPreview) {
    throw new Error("Конфликты изменились. Проверьте направления и программы ещё раз.");
  }
  if (resolutions.some((row) => row.include && (!row.destination || row.missingDestination))) {
    throw new Error("Выберите целевое направление для каждой включённой записи.");
  }

  const added: EducationMaterials = { subjects: [], courses: [], modules: [], lessons: [] };
  curriculum.subjects.forEach((subject, subjectIndex) => {
    const row = resolutions[subjectIndex];
    if (!row.include || !row.destination) return;

    const subjectId = row.destination.kind === "existing" ? row.destination.id : createId();
    if (row.destination.kind === "new") {
      added.subjects.push({
        id: subjectId, title: subject.title, description: subject.description,
        priority: subject.priority ?? defaultCurriculumPriority, isActive: true,
      });
    }
    subject.courses.forEach((course, courseIndex) => {
      if (!row.courses[courseIndex].importCourse) return;
      const courseId = createId();
      added.courses.push({ id: courseId, subjectId, title: course.title, description: course.description });
      course.modules.forEach((module, order) => {
        const moduleId = createId();
        added.modules.push({ id: moduleId, courseId, title: module.title, order });
        module.lessons.forEach((lesson, order) => {
          added.lessons.push({
            ...lesson, id: createId(), moduleId, order,
            status: (options.preserveStatuses ? lesson.status : undefined) ?? defaultCurriculumStatus,
          });
        });
      });
    });
  });

  if (!added.subjects.length && !added.courses.length) throw new Error("Выберите материалы для импорта.");
  const materials = {
    subjects: [...existing.subjects, ...added.subjects],
    courses: [...existing.courses, ...added.courses],
    modules: [...existing.modules, ...added.modules],
    lessons: [...existing.lessons, ...added.lessons],
  };
  educationMaterialsSchema.parse(materials);
  return { materials, added };
}
