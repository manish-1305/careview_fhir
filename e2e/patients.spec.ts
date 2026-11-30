import { expect, test, type Page } from "@playwright/test";

/**
 * End-to-end against the real FHIR server through the proxy.
 * Creates one clearly-labelled test patient and deletes it afterwards.
 */

const SHOTS = process.env.SCREENSHOT_DIR;
const suffix = Array.from({ length: 6 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("");
const family = `Testpatient${suffix}`;
let createdId: string | null = null;

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

test.describe.serial("patient management", () => {
  test.afterAll(async ({ request }) => {
    if (createdId) await request.delete(`/api/fhir/Patient/${createdId}`);
  });

  test("lists patients from the FHIR server", async ({ page }) => {
    await page.goto("/patients");
    await expect(page.getByRole("heading", { name: "Patients" })).toBeVisible();
    await expect(page.getByText(/\d+ patients? on the FHIR server/)).toBeVisible();
    const rows = page.locator("table tbody tr");
    await expect(rows.first()).toBeVisible();
    await expect(page.locator("table thead")).toContainText(/Patient\s*Gender\s*Date of birth/i);
    await shot(page, "01-list");
  });

  test("filters by gender and age on the server, kept in the URL", async ({ page }) => {
    await page.goto("/patients");
    await expect(page.locator("table tbody tr").first()).toBeVisible();
    const request = page.waitForRequest((r) => r.url().includes("/api/fhir/Patient?") && r.url().includes("gender=female"));
    await page.getByRole("radio", { name: "Female" }).click();
    expect((await request).url()).toContain("gender=female");
    await expect(page).toHaveURL(/gender=female/);
    await expect(page.getByText(/patients? match(es)? Female/)).toBeVisible();
    // Every row is female once the filtered page has arrived (auto-retries while it loads).
    await expect(page.locator("table tbody tr td:nth-child(2)").filter({ hasNotText: "Female" })).toHaveCount(0);
    await expect(page.locator("table tbody tr").first()).toBeVisible();

    // Livia Cartwright (born 1958) is 65+, so she drops out of 40-64 and is back under 65+.
    await page.getByRole("radio", { name: "40–64" }).click();
    await expect(page).toHaveURL(/age=40-64/);
    await expect(page.locator("table")).not.toContainText("Cartwright");
    await page.getByRole("radio", { name: "65+" }).click();
    await expect(page.locator("table tbody tr", { hasText: "Cartwright" })).toBeVisible();
    await shot(page, "01b-filters");

    // Filters survive a reload; Clear filters resets them.
    await page.reload();
    await expect(page.getByRole("radio", { name: "65+" })).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page).not.toHaveURL(/gender=|age=/);
  });

  test("validates the create form", async ({ page }) => {
    await page.goto("/patients");
    await page.getByRole("button", { name: "New patient" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "New patient" })).toBeVisible();

    await dialog.getByRole("button", { name: "Create patient" }).click();
    await expect(dialog.getByText("Given name is required")).toBeVisible();
    await expect(dialog.getByText("Family name is required")).toBeVisible();
    await expect(dialog.getByText("Select a gender")).toBeVisible();
    await expect(dialog.getByText("Date of birth is required")).toBeVisible();

    await dialog.getByLabel("Family name").fill("Smith2");
    await dialog.getByLabel("Date of birth").fill("2099-01-01");
    await dialog.getByLabel("Date of birth").blur();
    await expect(dialog.getByText("Family name can only contain letters")).toBeVisible();
    await expect(dialog.getByText("Date of birth cannot be in the future")).toBeVisible();
    await shot(page, "02-validation");

    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
  });

  test("creates, searches and edits a patient", async ({ page }) => {
    await page.goto("/patients");
    await expect(page.locator("table tbody tr").first()).toBeVisible();

    // Create
    await page.getByRole("button", { name: "New patient" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Given name(s)").fill("Zoe  Playwright");
    await dialog.getByLabel("Family name").fill(family);
    await dialog.locator("label", { hasText: "Other" }).click();
    await dialog.getByLabel("Date of birth").fill("1990-05-17");
    await expect(dialog.getByText(/Age today: \d+ years/)).toBeVisible();

    const createResponse = page.waitForResponse(
      (r) => r.url().endsWith("/api/fhir/Patient") && r.request().method() === "POST",
    );
    await dialog.getByRole("button", { name: "Create patient" }).click();
    const created = await (await createResponse).json();
    expect(created.resourceType).toBe("Patient");
    expect(created.name[0]).toMatchObject({ given: ["Zoe", "Playwright"], family });
    expect(created.gender).toBe("other");
    expect(created.birthDate).toBe("1990-05-17");
    createdId = created.id;

    await expect(dialog).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "created" })).toBeVisible();
    const firstRow = page.locator("table tbody tr").first();
    await expect(firstRow).toContainText(`Zoe Playwright ${family}`);
    await expect(firstRow).toContainText("Other");
    await expect(firstRow).toContainText("17 May 1990");

    // Search: partial, case-insensitive
    const search = page.getByLabel("Search patients by name");
    const searchRequest = page.waitForRequest((r) => r.url().includes("name=testpatient"));
    await search.fill(`testpatient${suffix.slice(0, 3)}`);
    const sent = await searchRequest;
    expect(new URL(sent.url()).searchParams.get("name")).toBe(`testpatient${suffix.slice(0, 3)}`);
    await expect(page.getByText(/1 patient matches/)).toBeVisible();
    await expect(page.locator("table tbody tr")).toHaveCount(1);
    await expect(page).toHaveURL(new RegExp(`q=testpatient${suffix.slice(0, 3)}`));
    await shot(page, "03-search");

    // Edit: pre-filled, PUT with If-Match
    await page.getByRole("button", { name: `Edit Zoe Playwright ${family}` }).click();
    await expect(dialog.getByLabel("Given name(s)")).toHaveValue("Zoe Playwright");
    await expect(dialog.getByLabel("Family name")).toHaveValue(family);
    await expect(dialog.getByLabel("Date of birth")).toHaveValue("1990-05-17");
    await expect(dialog.getByRole("radio", { name: "Other" })).toBeChecked();

    await dialog.getByLabel("Given name(s)").fill("Zoe");
    await dialog.locator("label", { hasText: "Female" }).click();
    await shot(page, "04-edit");
    const updateRequest = page.waitForRequest((r) => r.method() === "PUT");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    const put = await updateRequest;
    expect(put.url()).toContain(`/api/fhir/Patient/${createdId}`);
    expect(put.headers()["if-match"]).toBe('W/"1"');

    await expect(dialog).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "updated" })).toBeVisible();
    const row = page.locator("table tbody tr").first();
    await expect(row).toContainText(`Zoe ${family}`);
    await expect(row).toContainText("Female");

    // Details page
    await row.getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1, name: `Zoe ${family}` })).toBeVisible();
    await expect(page.getByRole("region", { name: "Demographics" })).toContainText("Female");
    await shot(page, "05-details");
  });

  test("shows a clear error and retries when the server fails", async ({ page }) => {
    let fail = true;
    await page.route("**/api/fhir/Patient?*", async (route) => {
      if (!fail) return route.continue();
      await route.fulfill({
        status: 500,
        contentType: "application/fhir+json",
        body: JSON.stringify({
          resourceType: "OperationOutcome",
          issue: [{ severity: "error", code: "exception", diagnostics: "HAPI-0001: Database unavailable" }],
        }),
      });
    });
    await page.goto("/patients");
    await expect(page.getByText("Could not load patients")).toBeVisible();
    await expect(page.getByText("The FHIR server had a problem (500): Database unavailable")).toBeVisible();
    await shot(page, "06-error");

    fail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("table tbody tr").first()).toBeVisible();
  });

  test("works on a phone-sized screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/patients");
    await expect(page.locator("ul li").first()).toBeVisible();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(390);
    await shot(page, "07-mobile");
  });
});
