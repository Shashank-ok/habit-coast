import { expect, test } from "@playwright/test";
test("weekly goals survive reload and stay scoped to their week", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Progress").click();
  await button("Set goal").click();
  await page.getByLabel("Completion goal (%)").fill("85");
  await page.getByLabel("Focus for the week").fill("Read after breakfast");
  await button("Save goal").click();
  await expect(
    page.getByText("Read after breakfast", { exact: true }),
  ).toBeVisible();
  await button("Next week").click();
  await expect(button("Set goal")).toBeVisible();
  await page.reload();
  await button("Progress").click();
  await expect(page.getByText(/85% completion/)).toBeVisible();
  await button("Edit goal").click();
  await button("Remove goal").click();
  await expect(button("Set goal")).toBeVisible();
});
test("CSV preview, cancellation, commit and duplicate retry on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Menu").click();
  await button("Expenses").click();
  const file = {
    name: "expenses.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      'Date,Name,Category,Amount,Currency\n2024-01-05,"Rail, express",Travel,10.99,INR\n2024-01-05,Other,Travel,20,USD',
    ),
  };
  const preview = async () => {
    await button("Import CSV").click();
    await page.getByLabel("Expense CSV").setInputFiles(file);
  };
  await preview();
  await expect(page.getByText("1 ready · 1 skipped")).toBeVisible();
  const dialog = page.getByRole("dialog");
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await button("Close").click();
  await preview();
  await button("Import 1 expense").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Rail, express")).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "1 shown" }),
  ).toContainText("10.99");
  await preview();
  await expect(page.getByText("0 ready · 2 skipped")).toBeVisible();
  await expect(page.getByText(/Duplicate expense/)).toBeVisible();
});
