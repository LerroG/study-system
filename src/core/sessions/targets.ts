import type { EducationMaterials } from "../../types";

export function resolveStudyLesson(data: EducationMaterials, lessonId: string) {
  const lesson = data.lessons.find(({ id }) => id === lessonId);
  if (!lesson) return;
  const module = data.modules.find(({ id }) => id === lesson.moduleId);
  if (!module) return;
  const course = data.courses.find(({ id }) => id === module.courseId);
  if (!course) return;
  const subject = data.subjects.find(({ id }) => id === course.subjectId);
  if (subject) return { subject, course, module, lesson };
}
