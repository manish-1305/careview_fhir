import { expect, test } from "@playwright/test";

/**
 * Patient details page against the challenge server's synthetic patient
 * Livia Argentina Cartwright (Synthea). The first visit can take ~60 s per section
 * on this server; later visits hit the proxy cache.
 */
const ID = "5a679223-9b20-8a82-7a20-d2da9c091acd";
const SLOW = { timeout: 180_000 };
const SHOTS = process.env.SCREENSHOT_DIR;

test.describe.configure({ timeout: 420_000 });

test("opens from the list and shows demographics, vitals, conditions, medications", async ({ page }) => {
  await page.goto("/patients");
  const row = page.locator("table tbody tr", { hasText: "Cartwright" });
  await expect(row).toBeVisible({ timeout: 120_000 });
  await row.locator("td").nth(2).click(); // the row itself, not the name link
  await expect(page).toHaveURL(new RegExp(`/patient/${ID}$`));

  // Demographics
  const demographics = page.getByRole("region", { name: "Demographics" });
  await expect(demographics.getByRole("heading", { level: 1 })).toHaveText("Livia Argentina Cartwright");
  await expect(demographics).toContainText("Female");
  await expect(demographics).toContainText("4 Jun 1958");

  // Vitals: one chart per vital; BP has systolic AND diastolic (85354-9 panel components)
  const vitals = page.locator("#vitals");
  await expect(vitals.locator("article[id^=chart-]")).toHaveCount(8, SLOW);
  await expect(vitals.locator("#chart-bp .recharts-line")).toHaveCount(2);
  await expect(vitals.locator("#chart-bp")).toContainText("Systolic");
  await expect(vitals.locator("#chart-bp")).toContainText("Diastolic");
  await expect(vitals.locator("#chart-heartRate .recharts-line-dot")).not.toHaveCount(0);
  await expect(vitals.locator("#chart-spo2")).toContainText("1 reading"); // SpO2 matched via its 2nd coding
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/e2e-details.png`, fullPage: true });

  // Chart ⇄ table toggle, kept in the URL
  await vitals.getByRole("radio", { name: /Table/ }).click();
  await expect(page).toHaveURL(/view=table/);
  const flowsheet = vitals.getByRole("table");
  await expect(flowsheet.getByRole("columnheader", { name: /Blood pressure/ })).toBeVisible();
  await expect(flowsheet.getByRole("rowheader").first()).toHaveText(/\d{1,2} \w{3} \d{4}/);
  await expect(flowsheet.getByRole("row", { name: /10 Sep 2025/ })).toContainText("112/87");

  // Units toggle
  await vitals.getByRole("radio", { name: /US units/ }).click();
  await expect(flowsheet.getByRole("columnheader", { name: /Weight/ })).toContainText("lb");
  await vitals.getByRole("radio", { name: /Metric units/ }).click();

  // Conditions: name + onset; active by default, "All" shows history
  const conditions = page.locator("#conditions");
  await expect(conditions.getByRole("table")).toContainText("Hyperlipidemia", SLOW);
  await expect(conditions.getByRole("table")).toContainText("26 Jul 2017");
  await expect(conditions.getByRole("table")).not.toContainText("Viral sinusitis");
  await conditions.getByRole("radio", { name: /^All/ }).click();
  await expect(conditions.getByRole("table")).toContainText("Viral sinusitis");

  // Medications: name + status, repeat orders grouped with history
  const meds = page.locator("#medications");
  await expect(meds.getByRole("table")).toContainText("Simvastatin 10 MG Oral Tablet", SLOW);
  await expect(meds.getByRole("table")).toContainText("Active");
  await meds.getByRole("button", { name: /Show 9 orders for Simvastatin/ }).click();
  await expect(meds.getByRole("list", { name: /Order history for Simvastatin/ }).getByRole("listitem")).toHaveCount(9);

  // Timeline
  await expect(page.locator("#timeline")).toContainText("Hyperlipidemia");
});

test("summarises what needs attention before the visit", async ({ page }) => {
  await page.goto(`/patient/${ID}`);
  const brief = page.getByRole("region", { name: "Before this visit" });
  await expect(brief).toContainText("Last check-up 10 Sep 2025", SLOW);
  await expect(brief).toContainText("since the check-up before, 4 Sep 2024");

  const attention = brief.locator("div", { has: page.getByRole("heading", { name: /Needs attention/ }) }).last();
  await expect(attention.getByRole("link", { name: /Creatinine.*Very high/ })).toBeVisible(SLOW);
  await expect(attention.getByRole("link", { name: /Triglycerides.*High.*New/ })).toBeVisible();
  await expect(attention).not.toContainText("SARS-CoV-2"); // detected in 2020, not recent

  await expect(brief).toContainText("Viral sinusitis");
  await expect(brief).toContainText("New May 2025, resolved Jun 2025");
  await expect(brief).toContainText("Ordered May 2025, now completed");
  await expect(brief).toContainText("Hyperlipidemia");
  await expect(brief).toContainText("Simvastatin 10 MG Oral Tablet");

  // Every line links to its evidence below.
  await attention.getByRole("link", { name: /Creatinine/ }).click();
  await expect(page).toHaveURL(/#labs$/);
});

test("shows lab results by panel, with trends, ranges and flags", async ({ page }) => {
  await page.goto(`/patient/${ID}`);
  const labs = page.locator("#labs");
  const table = labs.getByRole("table");
  await expect(table).toContainText("LDL cholesterol", SLOW);
  for (const panel of ["Lipids", "Diabetes", "Kidney & electrolytes", "Blood count", "Infection tests"]) {
    await expect(table.getByRole("rowheader", { name: new RegExp(`^${panel}`) })).toBeVisible();
  }
  // Creatinine 3.13 mg/dL is far above the female range (0.59-1.04).
  const creatinine = table.getByRole("row", { name: /Creatinine/ });
  await expect(creatinine).toContainText("3.13");
  await expect(creatinine).toContainText("Very high");
  await expect(creatinine).toContainText("0.59–1.04");
  await expect(labs.locator("svg[role=img]").first()).toBeVisible();

  // Full history for a test
  await labs.getByRole("button", { name: /Show 12 results for LDL cholesterol/ }).click();
  await expect(labs.getByRole("list", { name: /All results for LDL cholesterol/ }).getByRole("listitem")).toHaveCount(12);

  // Out-of-range filter keeps only flagged tests
  await labs.getByRole("radio", { name: /Out of range/ }).click();
  await expect(table).toContainText("Creatinine");
  await expect(table).not.toContainText("HDL cholesterol");
  await expect(table).toContainText("SARS-CoV-2");
});

test("shows section errors with retry, and empty states", async ({ page }) => {
  let failVitals = true;
  // Regexes, not globs: the vitals URL contains "subject=Patient/<id>" and a glob `*` stops at "/".
  await page.route(/\/api\/fhir\/Observation\?/, async (route) => {
    if (!failVitals) {
      return route.fulfill({
        contentType: "application/fhir+json",
        body: JSON.stringify({ resourceType: "Bundle", type: "searchset", total: 0, entry: [] }),
      });
    }
    await route.fulfill({
      status: 504,
      contentType: "application/fhir+json",
      body: JSON.stringify({
        resourceType: "OperationOutcome",
        issue: [{ severity: "error", code: "timeout", diagnostics: "The FHIR server took too long to respond." }],
      }),
    });
  });
  const empty = { contentType: "application/fhir+json", body: JSON.stringify({ resourceType: "Bundle", type: "searchset", entry: [] }) };
  await page.route(/\/api\/fhir\/Condition\?/, (route) => route.fulfill(empty));
  await page.route(/\/api\/fhir\/MedicationRequest\?/, (route) => route.fulfill(empty));

  await page.goto(`/patient/${ID}`);
  const vitals = page.locator("#vitals");
  await expect(vitals.getByText("Could not load vital signs")).toBeVisible();
  await expect(vitals.getByText("took too long to respond")).toBeVisible();
  await expect(page.locator("#labs").getByText("Could not load lab results")).toBeVisible();
  await expect(page.getByRole("region", { name: "Before this visit" })).toContainText("this summary may be incomplete");
  await expect(page.locator("#conditions")).toContainText("No conditions are recorded for this patient");
  await expect(page.locator("#medications")).toContainText("No medications are recorded for this patient");

  failVitals = false;
  await vitals.getByRole("button", { name: "Try again" }).click();
  await expect(vitals).toContainText("No vital signs are recorded for this patient");
  await page.locator("#labs").getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("#labs")).toContainText("No lab results are recorded for this patient");
});
