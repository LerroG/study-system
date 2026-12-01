import { calendarDate } from "../core/planner/calendar";

const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "full",
  timeZone: "UTC",
});

export function formatPlanDate(date: string): string {
  return dateFormatter.format(calendarDate(date));
}
