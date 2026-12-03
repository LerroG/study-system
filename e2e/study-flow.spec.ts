import { expect, test } from "@playwright/test";
import { addDirection, fixedDate, getSnapshot } from "./fixtures.ts";

test("направления, явный пересчёт и ручной учёт без повторного подтверждения", async ({ page }) => {
  await page.clock.setFixedTime(fixedDate);
  await page.goto("/subjects");
  await addDirection(page, "Математика");
  await addDirection(page, "Корейский");
  const korean = page.getByRole("listitem").filter({ hasText: "Корейский" });
  await korean.getByRole("button", { name: "Изменить" }).click();
  await korean.getByLabel("Приоритет").selectOption("high");
  await korean.getByLabel("Название").fill("Корейский язык");
  await korean.getByLabel("Цвет").fill("#6050a0");
  await korean.getByRole("button", { name: "Сохранить" }).click();
  await expect(korean).toContainText("Высокий приоритет");
  await expect(korean.locator(".subject-dot")).toHaveCSS("background-color", "rgb(96, 80, 160)");
  await korean.getByRole("button", { name: "Приостановить" }).click();
  await expect(korean).toContainText("На паузе");

  await page.getByRole("link", { name: "Настройки", exact: true }).click();
  await page.getByLabel("Четверг").fill("40");
  await page.getByRole("button", { name: "Сохранить расписание" }).click();
  await page.getByRole("link", { name: "Сегодня", exact: true }).click();
  const plan = page.getByRole("region", { name: "План дня" });
  await expect(plan).toContainText("60 мин в плане");
  await page.getByRole("button", { name: "Пересчитать оставшуюся нагрузку" }).click();
  await expect(plan).toContainText("40 мин в плане");
  await expect(plan.getByRole("heading", { name: "Корейский язык" })).toHaveCount(0);
  await plan.getByRole("button", { name: "Добавить время" }).click();
  await page.getByRole("dialog").getByLabel("Минуты").fill("12");
  await page.getByRole("dialog").getByRole("button", { name: "Сохранить" }).click();
  await expect(plan).toContainText("12 мин фактически");
  await plan.getByRole("button", { name: "Подтвердить время" }).click();
  await expect(page.getByRole("dialog")).toContainText("28 мин");
  await page.getByRole("dialog").getByRole("button", { name: "Подтвердить", exact: true }).click();
  await expect(plan).toContainText("40 мин фактически");
  await expect(plan.getByRole("button", { name: "Подтвердить время" })).toHaveCount(0);
  await expect.poll(() => getSnapshot(page)).toMatchObject({ version: 6, state: {
    studySessions: [{ durationSeconds: 720 }, { durationSeconds: 1680 }],
  } });

  await page.getByRole("link", { name: "Статистика" }).click();
  const history = page.getByRole("region", { name: "История занятий" });
  await expect(history.getByRole("listitem")).toHaveCount(2);
  await history.getByRole("combobox").selectOption({ label: "Корейский язык" });
  await expect(history).toContainText("Нет записей");
  await history.getByRole("combobox").selectOption({ label: "Математика" });
  await history.getByLabel("Дата занятия").fill("2026-12-02");
  await expect(history).toContainText("Нет записей");
  await history.getByLabel("Дата занятия").fill("2026-12-03");
  await expect(history.getByRole("listitem")).toHaveCount(2);
  await history.getByRole("button", { name: "Изменить запись, Математика" }).first().click();
  await page.getByRole("dialog").getByLabel("Минуты").fill("20");
  await page.getByRole("dialog").getByRole("button", { name: "Сохранить" }).click();
  await expect(history).toContainText("20 мин");
  await history.getByRole("button", { name: "Удалить запись, Математика" }).last().click();
  await page.getByRole("dialog").getByRole("button", { name: "Удалить", exact: true }).click();
  await expect(history.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("link", { name: "Направления" }).click();
  await page.getByRole("listitem").filter({ hasText: "Математика" }).getByRole("button", { name: "Удалить" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Архивировать" }).click();
  await expect(page.getByRole("heading", { name: "Математика" })).toBeHidden();
  await page.getByRole("link", { name: "Статистика" }).click();
  await expect(history).toContainText("Математика");
  await expect(history).toContainText("20 мин");
});

test("таймер вне плана восстанавливается после reload, исключает паузу и сохраняется один раз", async ({ page }) => {
  await page.clock.install({ time: fixedDate });
  await page.goto("/subjects");
  await addDirection(page, "Математика");
  await page.getByRole("link", { name: "Сегодня", exact: true }).click();
  await page.getByText("Изменить нагрузку на сегодня").click();
  await page.getByLabel("Доступно сегодня, мин").fill("0");
  await page.getByRole("button", { name: "Сохранить и пересчитать" }).click();
  await expect(page.getByText("Сегодня выходной.")).toBeVisible();
  await page.getByRole("button", { name: "Вне плана" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Запустить таймер" }).click();
  await page.clock.fastForward(6_000);
  await page.getByRole("button", { name: "Пауза", exact: true }).click();
  const clock = page.getByLabel("Длительность занятия");
  const frozen = await clock.textContent();
  expect(frozen).toMatch(/00:00:0[6-9]/);
  await page.clock.fastForward(60_000);
  await expect(clock).toHaveText(frozen!);
  await expect.poll(() => getSnapshot(page)).toMatchObject({ state: { activeTimer: { runningSince: null } } });
  await page.reload();
  await expect(clock).toHaveText(frozen!);
  await page.getByRole("button", { name: "Продолжить" }).click();
  await page.clock.fastForward(7_000);
  await expect(clock).not.toHaveText(frozen!);
  await page.getByRole("button", { name: "Уточнить время" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Минуты").fill("3");
  await dialog.getByLabel("Секунды").fill("5");
  await dialog.getByRole("button", { name: "Сохранить занятие" }).click();
  await expect(clock).toBeHidden();
  await expect.poll(() => getSnapshot(page)).toMatchObject({ state: {
    activeTimer: null, studySessions: [{ durationSeconds: 185, source: "timer" }],
  } });
  await page.reload();
  await expect(clock).toBeHidden();
  await page.getByRole("link", { name: "Статистика" }).click();
  await expect(page.getByRole("region", { name: "История занятий" })).toContainText("3 мин 5 с");
  await expect(page.getByRole("region", { name: "История занятий" }).getByRole("listitem")).toHaveCount(1);
});

test("обычное завершение таймера сохраняет фактическое время без формы", async ({ page }) => {
  await page.clock.install({ time: fixedDate });
  await page.goto("/subjects");
  await addDirection(page, "Программирование");
  await page.getByRole("link", { name: "Сегодня", exact: true }).click();
  await page.getByRole("button", { name: "Начать", exact: true }).click();
  await page.clock.fastForward(9_000);
  await page.getByRole("button", { name: "Завершить", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => getSnapshot(page)).toMatchObject({ state: { activeTimer: null,
    studySessions: [{ durationSeconds: expect.any(Number), source: "timer" }],
  } });
});

test("в полночь создаётся новый план с недельным лимитом, а вчерашний план сохраняется", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-03T18:59:00Z") });
  await page.goto("/subjects");
  await addDirection(page, "Физика");
  await page.getByRole("link", { name: "Сегодня", exact: true }).click();
  await page.getByText("Изменить нагрузку на сегодня").click();
  await page.getByLabel("Доступно сегодня, мин").fill("20");
  await page.getByRole("button", { name: "Сохранить и пересчитать" }).click();
  const plan = page.getByRole("region", { name: "План дня" });
  await expect(plan).toContainText("20 мин в плане");
  await page.clock.fastForward(2 * 60_000);
  await expect(page.locator(".page-heading time")).toHaveAttribute("datetime", "2026-12-04");
  await expect(plan).toContainText("30 мин в плане");
  await expect.poll(() => getSnapshot(page)).toMatchObject({ state: { dailyPlans: [
    { date: "2026-12-03", limitMinutes: 20 },
    { date: "2026-12-04", limitMinutes: 30 },
  ] } });
});
