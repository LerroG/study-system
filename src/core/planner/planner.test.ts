import { describe, expect, it } from "vitest";
import type { Priority, StudyData, Subject } from "../../types";
import { addDays } from "./calendar";
import { emptyStudyData } from "./defaults";
import { generateDailyPlan, plannedMinutes } from "./index";

function subject(id: string, priority: Priority, isActive = true): Subject {
  return { id, title: id, color: "#246142", priority, isActive, createdAt: 0, updatedAt: 0 };
}

const monday = "2026-11-30";
function fixture(): StudyData {
  const data = emptyStudyData();
  data.subjects = [subject("high", "high"), subject("medium", "medium"), subject("low", "low"), subject("paused", "high", false)];
  return data;
}

describe("daily planner", () => {
  it("respects caps, minimum, uniqueness and priority proportions in a fresh allocation", () => {
    const data = fixture();
    data.plannerSettings.weeklySchedule.monday = 90;
    const plan = generateDailyPlan(data, monday);
    expect(plan).toEqual(generateDailyPlan(data, monday));
    expect(plannedMinutes(plan)).toBe(90);
    expect(plan.allocations).toHaveLength(3);
    expect(new Set(plan.allocations.map((row) => row.subjectId)).size).toBe(3);
    expect(plan.allocations.every((row) => row.plannedMinutes >= 15 && row.plannedMinutes % 5 === 0)).toBe(true);
    expect(plan.allocations.some((row) => row.subjectId === "paused")).toBe(false);
    expect(plan.allocations.find((row) => row.subjectId === "high")!.plannedMinutes)
      .toBeGreaterThan(plan.allocations.find((row) => row.subjectId === "low")!.plannedMinutes);
  });

  it("treats the maximum as a cap and rotates directions across days", () => {
    const data = fixture();
    const first = generateDailyPlan(data, monday);
    expect(first.allocations).toHaveLength(2);
    data.studySessions = first.allocations.map((item) => ({
      id: item.id, subjectId: item.subjectId, durationSeconds: item.plannedMinutes * 60,
      studyDate: monday, source: "manual", startedAt: null, endedAt: null,
    }));
    const next = generateDailyPlan(data, addDays(monday, 1));
    const excluded = data.subjects.find((item) => item.isActive && !first.allocations.some((row) => row.subjectId === item.id));
    expect(next.allocations.map((item) => item.subjectId)).toContain(excluded?.id);
  });

  it("allows one short block, zero on days off, and handles a nonmultiple minimum", () => {
    const data = fixture();
    data.plannerSettings.minTaskMinutes = 17;
    for (const limit of [0, 8, 34, 37, 49]) {
      const plan = generateDailyPlan({ ...data, todayOverride: { date: monday, minutes: limit } }, monday);
      expect(plannedMinutes(plan)).toBe(limit);
      if (limit > 0 && limit < 17) expect(plan.allocations).toHaveLength(1);
      if (limit >= 17) expect(plan.allocations.every((row) => row.plannedMinutes >= 17)).toBe(true);
    }
  });

  it("balances real time by weight over several weeks and never carries missed minutes forward", () => {
    const data = fixture();
    data.plannerSettings.maxSubjectsPerDay = 1;
    for (const day of Object.keys(data.plannerSettings.weeklySchedule) as (keyof typeof data.plannerSettings.weeklySchedule)[]) {
      data.plannerSettings.weeklySchedule[day] = day === "sunday" ? 0 : 45;
    }
    const use = new Map<string, number>();
    for (let offset = 0; offset < 56; offset++) {
      const date = addDays(monday, offset);
      const plan = generateDailyPlan(data, date);
      data.dailyPlans.push(plan);
      if (offset % 7 === 6) expect(plan.allocations).toHaveLength(0);
      else expect(plannedMinutes(plan)).toBe(45);
      if (offset % 5 === 0) continue;
      for (const item of plan.allocations) {
        const durationSeconds = item.plannedMinutes * 60;
        data.studySessions.push({ id: date, subjectId: item.subjectId, durationSeconds,
          studyDate: date, source: "manual", startedAt: null, endedAt: null });
        use.set(item.subjectId, (use.get(item.subjectId) ?? 0) + 1);
      }
    }
    expect(use.get("low")).toBeGreaterThan(3);
    expect(use.get("medium")).toBeGreaterThan(use.get("low")!);
    expect(use.get("high")).toBeGreaterThan(use.get("medium")!);
    expect(use.get("high")).toBeLessThan(33);
  });

  it("regenerates within the new limit and takes all existing time into account", () => {
    const data = fixture();
    const original = generateDailyPlan(data, monday);
    data.todayOverride = { date: monday, minutes: 45 };
    data.studySessions.push({ id: "manual", subjectId: "paused", durationSeconds: 20 * 60,
      studyDate: monday, source: "manual", startedAt: null, endedAt: null });
    const revised = generateDailyPlan(data, monday, original);
    expect(plannedMinutes(revised)).toBe(25);
    expect(revised.allocations).toHaveLength(1);
    data.studySessions[0].durationSeconds = 46 * 60;
    expect(generateDailyPlan(data, monday, original).allocations).toEqual([]);
  });
});
