import { describe, expect, it } from "vitest";
import type { DailyPlan, EducationMaterials, PlannedTask, Priority } from "../../types";
import { daysBetween, getLocalDate, getWeekday } from "./calendar";
import { defaultPlannerSettings } from "./defaults";
import {
  calculatePlanStatistics, calculateSubjectScore, generateDailyPlan, getEligibleSubjects, getSubjectStudyHistory, selectNextLesson,
} from "./index";

const settings = defaultPlannerSettings();
const date = "2026-12-01";

function materialsFor(directions: { id: string; priority: Priority; minutes: number }[], lessonsPerCourse = 1): EducationMaterials {
  return {
    subjects: directions.map(({ id, priority }) => ({ id, title: id, priority, isActive: true })),
    courses: directions.map(({ id }) => ({ id: `course-${id}`, title: `course-${id}`, subjectId: id })),
    modules: directions.map(({ id }) => ({ id: `module-${id}`, title: `module-${id}`, courseId: `course-${id}`, order: 0 })),
    lessons: directions.flatMap(({ id, minutes }) => Array.from({ length: lessonsPerCourse }, (_, order) => ({
      id: `lesson-${id}-${order}`, title: `lesson-${id}-${order}`, moduleId: `module-${id}`, order,
      estimatedMinutes: minutes, status: "not_started" as const,
    }))),
  };
}

const directions = [
  { id: "high", priority: "high", minutes: 35 },
  { id: "medium", priority: "medium", minutes: 20 },
  { id: "low", priority: "low", minutes: 5 },
] satisfies Parameters<typeof materialsFor>[0];

function input(materials = materialsFor(directions), limitMinutes = 60) {
  return { materials, settings, date, limitMinutes, dailyPlans: [], retainedTasks: [] } satisfies Parameters<typeof generateDailyPlan>[0];
}

function record(subjectId: string, status: PlannedTask["status"], allocatedMinutes: number): PlannedTask {
  return {
    id: subjectId, subjectId, allocatedMinutes, status, lessonId: `lesson-${subjectId}-0`,
    subjectTitle: subjectId, courseTitle: "Программа", lessonTitle: "Урок", type: "study", reason: "Следующий урок",
    completedAt: status === "completed" ? "2026-12-01T10:00:00Z" : null,
  };
}

describe("daily planner", () => {
  it("uses local civil dates across months, years and daylight-saving boundaries", () => {
    expect(getLocalDate(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
    expect(getLocalDate(new Date(2026, 11, 31, 24))).toBe("2027-01-01");
    expect(getWeekday("2027-01-01")).toBe("friday");
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
  });

  it("leaves a day off empty, and excludes inactive or disconnected material", () => {
    const materials = materialsFor(directions);
    expect(generateDailyPlan(input(materials, 0))).toEqual([]);
    materials.subjects.forEach((subject) => { subject.isActive = false; });
    expect(generateDailyPlan(input(materials))).toEqual([]);
    materials.subjects.forEach((subject) => { subject.isActive = true; });
    materials.courses = materials.courses.filter((course) => course.subjectId !== "high");
    materials.modules = materials.modules.filter((module) => module.courseId !== "course-medium");
    materials.lessons = materials.lessons.filter((lesson) => lesson.moduleId !== "module-low");
    expect(getEligibleSubjects(materials)).toEqual([]);
  });

  it("follows block and lesson order and excludes fully completed courses", () => {
    const materials = materialsFor([directions[0]], 3);
    materials.modules.unshift({ id: "last-module", title: "Последний", courseId: "course-high", order: 1 });
    materials.lessons.reverse();
    materials.lessons.find(({ order }) => order === 0)!.status = "completed";
    materials.lessons.unshift({
      id: "last-lesson", title: "Последний", moduleId: "last-module", order: 0, estimatedMinutes: 5, status: "in_progress",
    });
    expect(selectNextLesson("high", materials)?.lesson.id).toBe("lesson-high-1");
    expect(generateDailyPlan(input(materials, 5))).toEqual([]);
    materials.lessons.forEach((lesson) => { lesson.status = "completed"; });
    expect(generateDailyPlan(input(materials))).toEqual([]);
  });

  it("prefers a course whose next lesson is in progress and otherwise keeps course order", () => {
    const materials = materialsFor([directions[0]], 2);
    materials.courses.push({ id: "course-other", title: "Другая", subjectId: "high" });
    materials.modules.push({ id: "module-other", title: "Другая", courseId: "course-other", order: 0 });
    materials.lessons.push({
      id: "lesson-other", title: "Другая", moduleId: "module-other", order: 0, estimatedMinutes: 50, status: "not_started",
    });
    expect(generateDailyPlan(input(materials))[0]).toMatchObject({ lessonId: "lesson-high-0", type: "study" });
    materials.lessons.at(-1)!.status = "in_progress";
    expect(generateDailyPlan(input(materials, 25))[0]).toMatchObject({ lessonId: "lesson-other", type: "continue", allocatedMinutes: 25 });
  });

  it("respects the limit, the minimum, and the exception for complete short lessons", () => {
    expect(generateDailyPlan(input(undefined, 45)).map(({ allocatedMinutes }) => allocatedMinutes)).toEqual([35, 10]);
    expect(generateDailyPlan(input(undefined, 43)).map(({ subjectId, allocatedMinutes }) => [subjectId, allocatedMinutes]))
      .toEqual([["high", 35], ["low", 5]]);
    expect(generateDailyPlan(input(undefined, 4))).toEqual([]);
    expect(generateDailyPlan(input(undefined, 120)).reduce((sum, task) => sum + task.allocatedMinutes, 0)).toBe(60);
  });

  it("limits subject count, ranks by weight and breaks ties by recency, priority and stable IDs", () => {
    const samePriority = materialsFor([
      { id: "b", priority: "high", minutes: 15 },
      { id: "a", priority: "high", minutes: 15 },
      { id: "c", priority: "low", minutes: 15 },
    ]);
    const base = { ...input(samePriority), settings: { ...settings, maxSubjectsPerDay: 1 } };
    expect(generateDailyPlan(base).map(({ subjectId }) => subjectId)).toEqual(["a"]);
    const oldDay = (date: string, tasks: PlannedTask[]): DailyPlan => ({
      date, tasks, limitMinutes: 90, createdAt: `${date}T00:00:00Z`, updatedAt: `${date}T12:00:00Z`,
    });
    expect(generateDailyPlan({
      ...base, dailyPlans: [oldDay("2026-11-20", [record("a", "completed", 15), record("b", "completed", 15)])],
    }).map(({ subjectId }) => subjectId)).toEqual(["c"]);
    expect(generateDailyPlan({
      ...base, dailyPlans: [oldDay("2026-11-30", [record("a", "completed", 12), record("b", "completed", 9), record("c", "completed", 4)])],
    }).map(({ subjectId }) => subjectId)).toEqual(["b"]);
    const afterWeights = { ...settings, maxSubjectsPerDay: 1, priorityWeights: { high: 1, medium: 0.9, low: 0.8 } };
    expect(generateDailyPlan({
      ...base, settings: afterWeights,
      dailyPlans: [oldDay("2026-11-30", [record("a", "completed", 12), record("b", "completed", 9), record("c", "completed", 4)])],
    }).map(({ subjectId }) => subjectId)).toEqual(["c"]);
    expect(calculateSubjectScore(21, 3)).toBe(7);
  });

  it("counts only completed tasks in the seven-day window and keeps older recency", () => {
    const plans = [
      { date: "2026-11-24", tasks: [record("high", "completed", 50), record("old", "completed", 2)] },
      { date: "2026-11-25", tasks: [record("high", "completed", 25)] },
      { date: "2026-11-28", tasks: [record("high", "pending", 60)] },
      { date: "2026-11-29", tasks: [record("high", "skipped", 60)] },
      { date: "2026-11-30", tasks: [record("high", "cancelled", 60)] },
      { date, tasks: [record("high", "completed", 15)] },
      { date: "2026-12-02", tasks: [record("high", "completed", 60)] },
    ];
    expect(getSubjectStudyHistory("high", plans, date)).toEqual({ completedMinutes: 40, lastStudiedOn: date });
    expect(getSubjectStudyHistory("old", plans, date)).toEqual({ completedMinutes: 0, lastStudiedOn: "2026-11-24" });
    expect(getSubjectStudyHistory("new", plans, date)).toEqual({ completedMinutes: 0, lastStudiedOn: undefined });
  });

  it("is deterministic and preserves space for retained tasks without scheduling duplicate subjects or lessons", () => {
    const base = {
      ...input(undefined, 25),
      retainedTasks: [record("high", "completed", 15), record("low", "skipped", 5)],
    };
    const result = generateDailyPlan(base);
    expect(generateDailyPlan(base)).toStrictEqual(result);
    expect(result).toMatchObject([{ subjectId: "medium", allocatedMinutes: 10 }]);
    const stats = calculatePlanStatistics({ limitMinutes: 10, tasks: base.retainedTasks });
    expect(stats).toMatchObject({ plannedMinutes: 15, completedMinutes: 15, excessMinutes: 5, unallocatedMinutes: 0 });
    expect(generateDailyPlan({ ...base, limitMinutes: 10 })).toEqual([]);
  });
});

describe("multi-day simulation", () => {
  it("keeps all three priorities in regular rotation over 42 days with one task a day", () => {
    const materials = materialsFor(directions.map((direction) => ({ ...direction, minutes: 30 })), 42);
    const plans: DailyPlan[] = [];
    const daysBySubject = new Map<string, number[]>();
    for (let day = 0; day < 42; day += 1) {
      const date = getLocalDate(new Date(2026, 10, 20 + day, 12));
      const tasks = generateDailyPlan({
        materials, settings: { ...settings, maxSubjectsPerDay: 1 }, date, limitMinutes: 30, dailyPlans: plans, retainedTasks: [],
      });
      expect(tasks).toHaveLength(1);
      const [task] = tasks;
      expect(task.allocatedMinutes).toBe(30);
      const completedAt = `${date}T12:00:00Z`;
      plans.push({ date, limitMinutes: 30, createdAt: completedAt, updatedAt: completedAt,
        tasks: [{ ...task, id: date, status: "completed", completedAt }] });
      materials.lessons.find(({ id }) => id === task.lessonId)!.status = "completed";
      daysBySubject.set(task.subjectId, [...(daysBySubject.get(task.subjectId) ?? []), day]);
    }
    const high = daysBySubject.get("high")!;
    const medium = daysBySubject.get("medium")!;
    const low = daysBySubject.get("low")!;
    expect(high.length).toBeGreaterThan(medium.length);
    expect(medium.length).toBeGreaterThanOrEqual(low.length);
    expect(low.length).toBeGreaterThanOrEqual(6);
    expect(low[0]).toBeLessThan(7);
    expect(low.slice(1).every((day, index) => day - low[index] <= 8)).toBe(true);
    expect(41 - low.at(-1)!).toBeLessThan(8);
  });
});
