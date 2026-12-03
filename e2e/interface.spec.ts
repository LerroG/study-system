import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { addDirection, fixedDate } from "./fixtures.ts";

for (const width of [320, 390, 768, 1280]) {
  test(`четыре раздела без горизонтальной прокрутки при ширине ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.clock.setFixedTime(fixedDate);
    await page.goto("/subjects");
    await addDirection(page, "Математика");
    await addDirection(page, "Программирование" + "ОченьДлинноеНазвание".repeat(6));
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const nav = page.getByRole("navigation", { name: "Основная навигация" });
      await expect(nav.getByRole("link")).toHaveCount(4);
      for (const name of ["Сегодня", "Направления", "Статистика", "Настройки"]) {
        await nav.getByRole("link", { name, exact: true }).click();
        await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(overflow, name).toBeLessThanOrEqual(1);
        if (width === 390 && name === "Сегодня") {
          await page.screenshot({ path: testInfo.outputPath(`today-${colorScheme}.png`), animations: "disabled" });
        }
      }
    }
  });
}

test("навигация с клавиатуры, возврат фокуса и доступность", async ({ page }) => {
  await page.clock.setFixedTime(fixedDate);
  await page.goto("/subjects");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Перейти к содержимому" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await addDirection(page, "Корейский язык");
  const remove = page.getByRole("button", { name: "Удалить", exact: true });
  await remove.click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Отмена" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(remove).toBeFocused();

  for (const [url, colorScheme] of [["/", "light"], ["/subjects", "dark"], ["/statistics", "light"], ["/settings", "dark"]] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto(url);
    await expect(page.locator("main h1")).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }))).toEqual([]);
  }

  await page.goto("/curriculum/import");
  await expect(page.getByRole("heading", { name: "Страница не найдена" })).toBeVisible();
});
