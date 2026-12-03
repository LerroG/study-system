import {
  defaultCurriculumPriority, defaultCurriculumStatus,
} from "../../schemas/curriculumSchemas";
import { curriculumMaterialsSchema } from "../../schemas/educationSchemas";
import { emptyLessonMaterials } from "../../schemas/lessonMaterialSchemas";
import type { LessonMaterials } from "../../schemas/lessonMaterialSchemas";
import type { EducationMaterials } from "../../types";
import type { CurriculumImportOptions } from "../../types/curriculum";
import { detectConflicts } from "./detectConflicts";
import { validateCurriculum } from "./parseCurriculum";

export function prepareImport(
  document: unknown,
  existing: EducationMaterials & Partial<LessonMaterials>,
  options: CurriculumImportOptions,
  expectedPreview: string,
  createId: () => string = () => crypto.randomUUID(),
  now = new Date().toISOString(),
) {
  const curriculum = validateCurriculum(document);
  const resolutions = detectConflicts(curriculum, existing, options);
  if (JSON.stringify(resolutions) !== expectedPreview) {
    throw new Error("Конфликты изменились. Проверьте направления и программы ещё раз.");
  }
  if (resolutions.some((row) => row.include && (!row.destination || row.missingDestination))) {
    throw new Error("Выберите целевое направление для каждой включённой записи.");
  }

  const added: EducationMaterials & LessonMaterials = { subjects: [], courses: [], modules: [], lessons: [], ...emptyLessonMaterials() };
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
        module.lessons.forEach(({ content, resources, ...lesson }, order) => {
          const lessonId = createId();
          added.lessons.push({
            ...lesson, id: lessonId, moduleId, order,
            status: (options.preserveStatuses ? lesson.status : undefined) ?? defaultCurriculumStatus,
          });
          if (content && Object.values(content).some((text) => text?.trim())) {
            added.lessonContents.push({
              lessonId, theory: content.theory ?? "", practice: content.practice ?? "", review: content.review ?? "",
              createdAt: now, updatedAt: now,
            });
          }
          for (const resource of resources ?? []) {
            added.learningResources.push({ ...resource, id: createId(), lessonId, createdAt: now });
          }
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
    lessonContents: [...(existing.lessonContents ?? []), ...added.lessonContents],
    lessonNotes: existing.lessonNotes ?? [],
    learningResources: [...(existing.learningResources ?? []), ...added.learningResources],
  };
  curriculumMaterialsSchema.parse(materials);
  return { materials, added };
}
