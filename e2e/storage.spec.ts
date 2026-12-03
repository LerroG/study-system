import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { addDirection, fixedDate, getSnapshot, legacySnapshot } from "./fixtures.ts";

test("переход на новую схему ждёт подтверждения и сохраняет полный старый снимок", async ({ page, context }) => {
  await page.clock.setFixedTime(fixedDate);
  await context.route("**/migration-fixture", (route) => route.fulfill({ body: "" }));
  await page.goto("/migration-fixture");
  await page.evaluate(async (snapshot) => {
    localStorage.setItem("study-system-theme", "dark");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("study-system");
      request.onupgradeneeded = () => request.result.createObjectStore("education-snapshots");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("education-snapshots", "readwrite");
      tx.objectStore("education-snapshots").put({ version: 5, state: snapshot }, "education");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, legacySnapshot);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Обновление Study System" })).toBeVisible();
  await expect(page.getByText(/конспекты и результаты повторений не переносятся/)).toBeVisible();
  await expect(getSnapshot(page)).resolves.toMatchObject({ version: 5 });
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Скачать полную копию старого формата" }).click();
  const file = await downloadEvent;
  const backup = JSON.parse(await readFile((await file.path())!, "utf8"));
  expect(backup).toMatchObject({ schemaVersion: 5, theme: "dark", data: legacySnapshot });
  await page.getByRole("button", { name: "Перенести данные" }).click();
  await expect(page.getByRole("heading", { name: "Сегодня" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(getSnapshot(page, "education-before-v6")).resolves.toMatchObject({ version: 5, theme: "dark", state: legacySnapshot });
  await expect(getSnapshot(page)).resolves.toMatchObject({ version: 6, state: {
    subjects: [{ id: "legacy-math", isActive: true }, { id: "legacy-other", isActive: false }],
    studySessions: [{ id: "old-session", durationSeconds: 780 }],
  } });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Сегодня" })).toBeVisible();
  await page.getByRole("link", { name: "Статистика" }).click();
  await expect(page.getByRole("region", { name: "История занятий" }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("region", { name: "История занятий" })).toContainText("13 мин");
});

test("резервная копия восстанавливает направления, настройки и оформление", async ({ page }) => {
  await page.clock.setFixedTime(fixedDate);
  await page.goto("/subjects");
  await addDirection(page, "Алгебра");
  await page.getByRole("link", { name: "Настройки" }).click();
  await page.getByRole("radio", { name: "Тёмная" }).check();
  await page.getByLabel("Четверг").fill("35");
  await page.getByRole("button", { name: "Сохранить расписание" }).click();
  const exportEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Скачать копию", exact: true }).click();
  const backup = await readFile((await (await exportEvent).path())!);
  expect(JSON.parse(backup.toString())).toMatchObject({ schemaVersion: 6, theme: "dark" });

  await page.getByRole("radio", { name: "Светлая" }).check();
  await page.getByLabel("Четверг").fill("70");
  await page.getByRole("button", { name: "Сохранить расписание" }).click();
  await page.getByRole("link", { name: "Направления" }).click();
  await addDirection(page, "Новая запись");
  await page.getByRole("link", { name: "Настройки" }).click();
  await page.getByLabel("Файл резервной копии").setInputFiles({
    name: "backup.json", mimeType: "application/json", buffer: backup,
  });
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Направлений: 1");
  const beforeRestore = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Восстановить", exact: true }).click();
  await beforeRestore;
  await expect(page.getByRole("status").filter({ hasText: "Резервная копия восстановлена" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Четверг")).toHaveValue("35");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("link", { name: "Направления" }).click();
  await expect(page.getByRole("heading", { name: "Алгебра" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Новая запись" })).toHaveCount(0);
});

test("вторая вкладка получает доступ только после освобождения хранилища", async ({ page, context }) => {
  await page.goto("/subjects");
  await addDirection(page, "История");
  const second = await context.newPage();
  await second.goto("/subjects");
  await expect(second.getByRole("alert")).toContainText("открыт в другой вкладке");
  await page.close();
  await expect(async () => {
    await second.getByRole("button", { name: "Повторить загрузку" }).click({ timeout: 800 });
    await expect(second.getByRole("heading", { name: "История", exact: true })).toBeVisible({ timeout: 800 });
  }).toPass();
});
