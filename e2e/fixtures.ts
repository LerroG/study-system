import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export const fixedDate = new Date("2026-12-03T07:00:00Z");

export async function addDirection(page: Page, title: string) {
  await page.getByLabel("Название направления").fill(title);
  await page.getByRole("button", { name: "Добавить", exact: true }).click();
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
}

export async function getSnapshot(page: Page, key = "education") {
  return page.evaluate(async (key) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("study-system");
      request.onupgradeneeded = () => request.result.createObjectStore("education-snapshots");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const request = db.transaction("education-snapshots").objectStore("education-snapshots").get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  }, key);
}

export const legacySnapshot = {
  subjects: [{ id: "legacy-math", title: "Математика", priority: "high", isActive: true },
    { id: "legacy-other", title: "Другой предмет", priority: "low", isActive: false }],
  courses: [{ id: "old-course", subjectId: "legacy-math", title: "Программа" }],
  lessonNotes: [{ text: "Полный старый снимок" }],
  dailyPlans: [{ date: "2026-12-02", limitMinutes: 60, tasks: [
    { id: "old-task", subjectId: "legacy-math", allocatedMinutes: 30, status: "completed" },
    { id: "other-task", subjectId: "legacy-other", allocatedMinutes: 15, status: "pending" },
  ] }],
  studySessions: [{ id: "old-session", subjectId: "legacy-math", subjectTitle: "Математика", plannedTaskId: "old-task",
    studyDate: "2026-12-02", source: "manual", startedAt: null, endedAt: null, durationSeconds: 780 }],
};
