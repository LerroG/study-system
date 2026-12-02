import type { Curriculum, CurriculumImportOptions, SubjectDestination } from "../../types/curriculum";
import type { EducationMaterials } from "../../types";

type Destinations = Pick<EducationMaterials, "subjects" | "courses">;
type CourseMatches = { count: number; last: string };

function normalizedTitle(title: string) {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

export function detectConflicts(curriculum: Curriculum, existing: Destinations, options: CurriculumImportOptions) {
  const subjectIdsByTitle = new Map<string, string[]>();
  const existingSubjectIds = new Set(existing.subjects.map(({ id }) => id));
  for (const subject of existing.subjects) {
    const title = normalizedTitle(subject.title);
    const ids = subjectIdsByTitle.get(title) ?? [];
    ids.push(subject.id);
    subjectIdsByTitle.set(title, ids);
  }

  const coursesByDestination = new Map<string, Map<string, CourseMatches>>();
  for (const course of existing.courses) {
    const key = JSON.stringify(["existing", course.subjectId]);
    const courses = coursesByDestination.get(key) ?? new Map<string, CourseMatches>();
    const title = normalizedTitle(course.title);
    courses.set(title, { count: (courses.get(title)?.count ?? 0) + 1, last: `existing:${course.id}` });
    coursesByDestination.set(key, courses);
  }

  return curriculum.subjects.map((subject, subjectIndex) => {
    const choice = options.subjects[subjectIndex];
    const include = choice?.include ?? true;
    const matches = subjectIdsByTitle.get(normalizedTitle(subject.title)) ?? [];
    const destination: SubjectDestination | undefined = choice?.destination ?? (matches.length === 0 ? { kind: "new" } : undefined);
    const missingDestination = destination?.kind === "existing" && !existingSubjectIds.has(destination.id);
    const destinationKey = destination?.kind === "existing"
      ? JSON.stringify(["existing", destination.id]) : JSON.stringify(["new", subjectIndex]);
    const targetCourses = coursesByDestination.get(destinationKey) ?? new Map<string, CourseMatches>();

    const courses = subject.courses.map((course, courseIndex) => {
      const courseChoice = choice?.courses[courseIndex];
      const selected = courseChoice?.include ?? true;
      const title = normalizedTitle(course.title);
      const conflicts = include && destination && !missingDestination ? targetCourses.get(title) : undefined;
      const conflict = conflicts ? JSON.stringify([destinationKey, conflicts.count, conflicts.last]) : undefined;
      const importCourse = include && selected && !!destination && !missingDestination &&
        (!conflict || courseChoice?.confirmedConflict === conflict);
      if (importCourse) {
        targetCourses.set(title, { count: (conflicts?.count ?? 0) + 1, last: `incoming:${subjectIndex}:${courseIndex}` });
      }
      return { selected, conflict, importCourse };
    });

    coursesByDestination.set(destinationKey, targetCourses);
    return { include, matches, destination, missingDestination, courses };
  });
}
