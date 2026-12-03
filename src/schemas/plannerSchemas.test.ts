import { describe, expect, it } from "vitest";
import { emptyPlannerData } from "../core/planner/defaults";
import { emptySessionData } from "../core/sessions";
import { emptyLessonMaterials } from "./lessonMaterialSchemas";
import { emptyAssistantData } from "./assistantSchemas";
import { educationDataSchema } from "./educationSchemas";
import { dailyPlanSchema, plannerSettingsSchema } from "./plannerSchemas";

const timestamp = "2026-12-01T07:00:00.000Z";
const task = {
  id: "task", subjectId: "deleted-subject", lessonId: "deleted-lesson", subjectTitle: "Направление",
  courseTitle: "Программа", lessonTitle: "Урок", allocatedMinutes: 15, status: "completed", type: "study",
  reason: "Объяснение", completedAt: timestamp,
};
const plan = { date: "2026-12-01", limitMinutes: 15, tasks: [task], createdAt: timestamp, updatedAt: timestamp };

describe("planner schemas", () => {
  it("validates historical snapshots independently of live lesson links", () => {
    const data = {
      subjects: [], courses: [], modules: [], lessons: [],
      ...emptyPlannerData(), ...emptySessionData(), ...emptyLessonMaterials(), ...emptyAssistantData(), dailyPlans: [plan],
    };
    expect(educationDataSchema.safeParse(data).success).toBe(true);
    expect(educationDataSchema.safeParse({ ...data, dailyPlans: [plan, plan] }).success).toBe(false);
    expect(educationDataSchema.safeParse({ ...data, dailyOverrides: { "2026-02-30": 10 } }).success).toBe(false);
  });

  it("rejects duplicate tasks or lessons, missing snapshots and inconsistent completion", () => {
    expect(dailyPlanSchema.safeParse({ ...plan, tasks: [task, task] }).success).toBe(false);
    expect(dailyPlanSchema.safeParse({ ...plan, tasks: [task, { ...task, id: "other" }] }).success).toBe(false);
    expect(dailyPlanSchema.safeParse({ ...plan, tasks: [{ ...task, courseTitle: "" }] }).success).toBe(false);
    expect(dailyPlanSchema.safeParse({ ...plan, tasks: [{ ...task, status: "skipped" }] }).success).toBe(false);
    expect(dailyPlanSchema.safeParse({ ...plan, tasks: [{ ...task, completedAt: null }] }).success).toBe(false);
  });

  it("preserves the original allocations when the current limit shrinks", () => {
    expect(dailyPlanSchema.safeParse({ ...plan, limitMinutes: 5 }).success).toBe(true);
    expect(dailyPlanSchema.safeParse({
      ...plan, limitMinutes: 5, tasks: [{ ...task, status: "pending", completedAt: null }],
    }).success).toBe(true);
  });

  it("requires whole minutes and strictly ordered positive weights", () => {
    const { plannerSettings } = emptyPlannerData();
    expect(plannerSettingsSchema.safeParse(plannerSettings).success).toBe(true);
    expect(plannerSettingsSchema.safeParse({ ...plannerSettings, minTaskMinutes: 0 }).success).toBe(false);
    expect(plannerSettingsSchema.safeParse({ ...plannerSettings, maxSubjectsPerDay: 1.5 }).success).toBe(false);
    expect(plannerSettingsSchema.safeParse({ ...plannerSettings, priorityWeights: { high: 3, medium: 2, low: 2 } }).success).toBe(false);
  });
});
