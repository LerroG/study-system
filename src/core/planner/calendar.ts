export const weekdays = [
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
] as const;

export function getLocalDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// UTC is used only as a coordinate for civil dates, so DST never changes a day count.
export function calendarDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

export function daysBetween(from: string, to: string): number {
  return (calendarDate(to).getTime() - calendarDate(from).getTime()) / 86_400_000;
}

export function getWeekday(date: string) {
  return weekdays[(calendarDate(date).getUTCDay() + 6) % weekdays.length];
}

export function addDays(date: string, days: number): string {
  const shifted = calendarDate(date);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

export function startOfWeek(date: string): string {
  return addDays(date, -((calendarDate(date).getUTCDay() + 6) % 7));
}
