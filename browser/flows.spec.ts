import { test, expect } from "@playwright/test";
test("habit, bills and guided coach", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await expect(page.getByText("2 of 4 done")).toBeVisible();
  await button("Add habit").click();
  await page.getByLabel("Habit name").fill("Study");
  await button("Save habit").click();
  await button("Study").click();
  await button("Minimum · 2 minutes").click();
  await expect(page.getByText("3 of 5 done")).toBeVisible();
  await page.reload();
  await expect(page.getByText("3 of 5 done")).toBeVisible();
  await button("AI Coach").click();
  await button("I missed a habit").click();
  await button("Wrong time").click();
  await button("Review change").click();
  await button("Apply change").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button("Expenses").click();
  await button("+ Bill").click();
  await page.getByLabel("Name", { exact: true }).fill("Electricity");
  await page.getByLabel("Amount", { exact: false }).fill("40");
  await button("Save").click();
  await page
    .locator(".row")
    .filter({ hasText: "Electricity" })
    .getByText("Mark paid")
    .click();
  await button("Confirm payment").click();
  await expect(
    page.locator(".row").filter({ hasText: "Electricity" }),
  ).toHaveCount(2);
  await expect(
    page.locator(".row").filter({ hasText: "Electricity" }).first(),
  ).toContainText("Paid");
  await button("Settings").click();
  await page.getByLabel("Dark mode").check();
  await button("Progress").click();
  await expect(
    page.getByText("Weekly completion", { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("navigation and layouts", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await button("Collapse sidebar");
  await button("Expand sidebar");
  async function button(name: string) {
    await page.getByRole("button", { name, exact: true }).click();
  }
  for (const width of [1350, 768, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const tab of [
      "Today",
      "Progress",
      "Expenses",
      "AI Coach",
      "Settings",
    ]) {
      if (width < 761) await button("Menu");
      await button(tab);
      await expect(
        page.getByRole("heading", { name: tab, exact: true }),
      ).toBeVisible();
      await page.waitForTimeout(200);
      await page.screenshot({
        path: ".local/" + tab + width + ".png",
        fullPage: true,
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        tab,
      ).toBeLessThanOrEqual(width);
    }
  }
});

test("private demo reset, approval, quiet memory and closed-site catch-up", async ({
  page,
}) => {
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  page.on("dialog", (dialog) => dialog.accept());
  // The freeze bank is monthly. Keep this scenario away from the reset boundary.
  const start = Date.UTC(2026, 5, 10, 12);
  await page.clock.setFixedTime(new Date(start));
  await page.goto("/");
  await btn("Settings").click();
  await btn("Start empty").click();
  await expect(btn("About demo")).toBeVisible();
  await btn("Today").click();
  await btn("Add habit").click();
  await page.getByLabel("Habit name").fill("Draw");
  await page.getByLabel("Reminder", { exact: true }).fill("09:00");
  await btn("Save habit").click();
  await btn("AI Coach").click();
  await btn("I missed a habit").click();
  await btn("Too tired").click();
  await btn("Remember this").click();
  await btn("Dismiss").click();
  await btn("Today").click();
  await expect(page.getByText(/Give yourself permission/)).toBeVisible();
  await btn("Settings").click();
  await btn("Forget").click();
  await btn("Today").click();
  await expect(page.getByText(/Give yourself permission/)).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Draw" }).click();
  await page.clock.setFixedTime(new Date(start + 3 * 86400000));
  await page.reload();
  await btn("Progress").click();
  await expect(page.getByText("0 / 2")).toBeVisible();
  await expect(page.getByText("1 day", { exact: true }).first()).toBeVisible();
});
