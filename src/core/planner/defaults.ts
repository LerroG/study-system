import type { PlannerSettings, StudyData } from "../../types";

export const minutesPerDay = 1440;
export const subjectColors = ["#367e64", "#5275b2", "#9b5683", "#996128", "#785abe", "#337e93"];

export function defaultPlannerSettings(): PlannerSettings {
  return {
    weeklySchedule: { monday: 60, tuesday: 60, wednesday: 60, thursday: 60, friday: 30, saturday: 120, sunday: 90 },
    maxSubjectsPerDay: 3,
    minTaskMinutes: 15,
    priorityWeights: { high: 3, medium: 2, low: 1 },
  };
}

export function emptyStudyData(): StudyData {
  return { subjects: [], plannerSettings: defaultPlannerSettings(), todayOverride: null, dailyPlans: [], studySessions: [], activeTimer: null };
}
