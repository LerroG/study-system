import type { z } from "zod";
import type {
  activeTimerSchema, dailyPlanSchema, plannerSettingsSchema, prioritySchema,
  snapshotSchema, studySessionSchema, subjectSchema, themeSchema,
} from "../storage/schema";

export type Priority = z.infer<typeof prioritySchema>;
export type Subject = z.infer<typeof subjectSchema>;
export type PlannerSettings = z.infer<typeof plannerSettingsSchema>;
export type DailyPlan = z.infer<typeof dailyPlanSchema>;
export type PlannedAllocation = DailyPlan["allocations"][number];
export type StudySession = z.infer<typeof studySessionSchema>;
export type ActiveTimer = z.infer<typeof activeTimerSchema>;
export type StudyData = z.infer<typeof snapshotSchema>;
export type Theme = z.infer<typeof themeSchema>;
