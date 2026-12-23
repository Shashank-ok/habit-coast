import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
test("correct a previous amount, export filtered expenses and restore a backup", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  page.on("dialog", (d) => d.accept());
  await page.goto("/");
  await button("Read 10 pages").click();
  await page.getByLabel("Actual pages").fill("7");
  await button("Log amount").click();
  await expect(page.getByText("3 of 4 done")).toBeVisible();
  await button("Progress").click();
  await page.getByLabel("Filter habit").selectOption("h2");
  await page.locator(".heat button").nth(26).click();
  await page.getByRole("spinbutton").fill("14");
  await button("Save check-ins").click();
  await expect(page.getByText(/History updated/)).toBeVisible();
  await page.locator(".heat button").nth(26).click();
  await expect(page.getByRole("spinbutton")).toHaveValue("14");
  await button("Close").click();
  await button("Expenses").click();
  await page.getByLabel("Category filter").selectOption("Food");
  await page.getByLabel("Sort transactions").selectOption("Lowest");
  await expect(page.getByText(/2 shown/)).toBeVisible();
  const download = page.waitForEvent("download");
  await button("Export CSV").click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(csv).toContain("Lunch");
  expect(csv.indexOf("Lunch")).toBeLessThan(csv.indexOf("Groceries"));
  expect(csv).not.toContain("Train pass");
  await button("Settings").click();
  const file = page.waitForEvent("download");
  await button("Export JSON").click();
  const path = await (await file).path();
  await button("Start empty").click();
  await page.getByLabel("Import backup").setInputFiles(path);
  await expect(page.getByText(/Replace this browser/)).toBeVisible();
  await button("Export current & replace").click();
  await expect(page.getByText("Backup restored.")).toBeVisible();
  await button("Today").click();
  await expect(page.getByText("3 of 4 done")).toBeVisible();
});
test("timer and templates require explicit logging and persist the result", async ({
  page,
}) => {
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.clock.install();
  await page.goto("/");
  await btn("Add habit").click();
  await page.getByText("Start with a template").click();
  await btn("Evening walk").click();
  await btn("Save habit").click();
  await btn("Evening walk").click();
  await page.getByText("Focus timer").click();
  await btn("Start timer").click();
  await btn("Pause").click();
  await page.clock.fastForward(1300000);
  await btn("Resume").click();
  await page.clock.fastForward(1300000);
  await expect(page.getByText("Session complete")).toBeVisible();
  await expect(page.getByText("2 of 5 done")).toBeVisible();
  await btn("Add 20 min to today").click();
  await expect(page.getByText("3 of 5 done")).toBeVisible();
  await btn("AI Coach").click();
  await btn("Review my week").click();
  await expect(page.getByText(/Previous seven days/)).toBeVisible();
});
test("an overdue reminder opens its month and stays unpaid until confirmation", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.clock.setFixedTime(new Date("2026-06-12T12:00:00Z"));
  await page.goto("/");
  await button("Expenses").click();
  await button("+ Bill").click();
  await page.getByLabel("Name", { exact: true }).fill("Old plan");
  await page.getByLabel("Amount", { exact: false }).fill("250");
  await page.getByLabel("First due date").fill("2026-05-30");
  await button("Save").click();
  await button("Today").click();
  await button("Reminders").click();
  await button("Old plan · due 2026-05-30").click();
  await expect(page.getByText("May 2026", { exact: true })).toBeVisible();
  await expect(button("Mark paid")).toBeVisible();
  await button("Back to this month").click();
  await expect(page.getByText("June 2026", { exact: true })).toBeVisible();
});
test("local account with a separate demo, reload, logout, sign-in and removal", async ({
  page,
}) => {
  test.skip(!process.env.LOCAL_E2E, "Only run against local account mode");
  const email = randomUUID() + "@example.org",
    pass = randomUUID();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  page.on("dialog", (d) => d.accept());
  await page.goto("/");
  const credentials = async (mode: string) => {
    await button("Sign in").first().click();
    if (mode === "Register") await button(mode).click();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(pass);
    await page
      .getByRole("dialog")
      .getByRole("button", { name: mode, exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };
  await credentials("Register");
  await expect(page.getByText("0 of 0 done")).toBeVisible();
  await button("Add habit").click();
  await page.getByLabel("Habit name").fill("Stretch legs");
  await button("Save habit").click();
  await expect(button("Stretch legs")).toBeVisible();
  await page.reload();
  await expect(button("Stretch legs")).toBeVisible();
  await button("Settings").click();
  await button("Sign out").click();
  await expect(page.getByText("2 of 4 done")).toBeVisible();
  await credentials("Sign in");
  await expect(button("Stretch legs")).toBeVisible();
  await button("Settings").click();
  await button("Delete account").click();
  await expect(page.getByText("2 of 4 done")).toBeVisible();
  await button("Sign in").first().click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(pass);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  await expect(page.getByText("Check your email and password.")).toBeVisible();
});
