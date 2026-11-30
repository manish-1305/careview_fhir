import { expect, test } from "@playwright/test";

/** The landing page at "/" pitches the app and gets reviewers into it in one click. */
test("landing page explains the app and opens it in one click", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Know what needs attention before the patient walks in.");
  await expect(page.getByRole("img", { name: /Before this visit card/ })).toBeVisible();
  for (const feature of ["Before this visit", "Find patients fast", "Vital signs", "Lab results", "Clinical timeline"]) {
    await expect(page.getByRole("heading", { level: 3, name: feature })).toBeVisible();
  }

  // "Open the app" goes to the patient list.
  await page.getByRole("link", { name: "Open the app" }).first().click();
  await expect(page).toHaveURL(/\/patients$/);
  await expect(page.getByRole("heading", { name: "Patients" })).toBeVisible();
  await expect(page.locator("table tbody tr").first()).toBeVisible({ timeout: 120_000 });

  // The logo returns to the landing page; "See an example patient" opens the demo record.
  await page.getByRole("link", { name: "CareView" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole("link", { name: "See an example patient" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Livia Argentina Cartwright");
  await expect(page.getByRole("region", { name: "Before this visit" })).toBeVisible();

  // The header's Patients link and the page's back link both lead to the list.
  await page.getByRole("link", { name: "All patients" }).click();
  await expect(page).toHaveURL(/\/patients$/);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Patients" }).click();
  await expect(page).toHaveURL(/\/patients$/);
});
