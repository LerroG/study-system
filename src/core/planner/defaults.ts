import type { PlannerData, PlannerSettings } from "../../types";

export const minutesPerDay = 1440;

export function defaultPlannerSettings(): PlannerSettings {
  return {
    weeklySchedule: { monday: 60, tuesday: 60, wednesday: 60, thursday: 60, friday: 30, saturday: 120, sunday: 90 },
    maxSubjectsPerDay: 3,
    minTaskMinutes: 10,
    priorityWeights: { high: 3, medium: 2, low: 1 },
  };
}

export function emptyPlannerData(): PlannerData {
  return { plannerSettings: defaultPlannerSettings(), dailyOverrides: {}, dailyPlans: [] };
}
