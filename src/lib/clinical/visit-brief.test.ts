import type { Observation } from "fhir/r4";
import { describe, expect, it } from "vitest";
import type { ConditionItem } from "./conditions";
import { parseLabs } from "./labs";
import type { MedicationGroup } from "./medications";
import { buildVisitBrief, monthYear } from "./visit-brief";
import { parseVitals } from "./vitals";

const loinc = (code: string) => ({ system: "http://loinc.org", code });
const obs = (id: string, code: string, when: string, value: number, unit: string, extra: Partial<Observation> = {}): Observation => ({
  resourceType: "Observation",
  id,
  status: "final",
  code: { coding: [loinc(code)] },
  effectiveDateTime: when,
  encounter: { reference: `Encounter/${when.slice(0, 10)}` },
  valueQuantity: { value, unit, code: unit },
  ...extra,
});

// Two check-ups a year apart, like the challenge server's Synthea patients.
const readings = parseVitals([
  obs("hr-old", "8867-4", "2024-09-04T10:00:00Z", 72, "/min"),
  obs("hr-new", "8867-4", "2025-09-10T10:00:00Z", 75, "/min"),
  obs("bmi-new", "39156-5", "2025-09-10T10:00:00Z", 27.7, "kg/m2"),
]);
const labs = parseLabs([
  obs("tg-old", "2571-8", "2024-09-05T10:00:00Z", 118, "mg/dL"),
  obs("tg-new", "2571-8", "2025-09-17T10:00:00Z", 157, "mg/dL"),
  obs("cr-old", "38483-4", "2024-09-05T10:00:00Z", 2.83, "mg/dL"),
  obs("cr-new", "38483-4", "2025-09-17T10:00:00Z", 3.13, "mg/dL"),
  obs("ldl-old", "18262-6", "2024-09-05T10:00:00Z", 141, "mg/dL"),
  obs("ldl-new", "18262-6", "2025-09-17T10:00:00Z", 83, "mg/dL"),
  // Detected in 2020: long before the last check-up, so not "needs attention" today.
  { ...obs("covid", "94531-1", "2020-12-31T10:00:00Z", 0, ""), valueQuantity: undefined, valueCodeableConcept: { text: "Detected (qualifier value)" } },
]);
const cond = (id: string, name: string, onset: string, extra: Partial<ConditionItem> = {}): ConditionItem => ({
  id,
  name,
  type: "disorder",
  clinicalStatus: "active",
  active: true,
  onset,
  ...extra,
});
const conditions: ConditionItem[] = [
  cond("hl", "Hyperlipidemia", "2010-01-01"),
  cond("sin", "Viral sinusitis", "2025-05-18", { active: false, clinicalStatus: "resolved", abatement: "2025-06-11" }),
  cond("iso", "Social isolation", "2021-08-18", { type: "finding", active: false, clinicalStatus: "resolved", abatement: "2025-09-10" }),
  cond("old", "Gingivitis", "2023-08-30", { active: false, clinicalStatus: "resolved", abatement: "2023-09-13" }),
];
const med = (key: string, name: string, extra: Partial<MedicationGroup>): MedicationGroup => ({
  key,
  name,
  status: "active",
  active: true,
  reasons: [],
  orders: [],
  ...extra,
});
const medications: MedicationGroup[] = [
  med("simva", "Simvastatin", { firstOrdered: "2015-01-01", lastOrdered: "2025-09-17" }),
  med("amox", "Amoxicillin", { status: "completed", active: false, firstOrdered: "2024-07-31", lastOrdered: "2025-05-18" }),
  med("new", "Naproxen", { firstOrdered: "2025-02-01", lastOrdered: "2025-02-01" }),
];

const brief = buildVisitBrief({ birthDate: "1958-06-04", gender: "female", readings, labs, conditions, medications });

describe("visit brief", () => {
  it("counts changes since the check-up before the last one", () => {
    expect(brief.lastVisit?.slice(0, 10)).toBe("2025-09-10");
    expect(brief.since).toEqual({ iso: "2024-09-04T10:00:00Z", kind: "previous-visit" });
  });

  it("lists what needs attention, most severe first, marking results that were in range before", () => {
    expect(brief.attention.map((i) => [i.label, i.flag?.label, !!i.isNew])).toEqual([
      ["Creatinine", "Very high", false],
      ["BMI", "Overweight", false],
      ["Triglycerides", "High", true],
    ]);
    expect(brief.attention[0]).toMatchObject({ section: "labs", detail: "3.13 mg/dL, was 2.83" });
    expect(brief.attention.find((i) => i.label === "BMI")?.section).toBe("vitals");
  });

  it("lists problems, medication courses and labs that changed, newest first", () => {
    expect(brief.changes.map((i) => `${i.label}: ${i.detail}`)).toEqual([
      "LDL cholesterol: Back in range: 83 mg/dL, was 141",
      "Social isolation: Resolved Sep 2025",
      "Viral sinusitis: New May 2025, resolved Jun 2025",
      "Amoxicillin: Ordered May 2025, now completed",
      "Naproxen: Started Feb 2025, current",
    ]);
  });

  it("keeps the ongoing picture: active problems and current medications", () => {
    expect(brief.activeProblems).toEqual(["Hyperlipidemia"]);
    expect(brief.currentMedications).toEqual(["Simvastatin", "Naproxen"]);
  });

  it("falls back to the last year of the record when there is no earlier check-up", () => {
    const b = buildVisitBrief({ birthDate: "1958-06-04", labs, conditions: [], medications: [] });
    expect(b.lastVisit).toBeUndefined();
    expect(b.since?.kind).toBe("one-year");
    expect(b.attention.map((i) => i.label)).toEqual(["Creatinine", "Triglycerides"]);
  });

  it("works with nothing loaded yet", () => {
    expect(buildVisitBrief({})).toMatchObject({ attention: [], changes: [], activeProblems: [], currentMedications: [] });
  });

  it("formats month and year", () => {
    expect(monthYear("2025-09-17T10:00:00+05:30")).toBe("Sep 2025");
    expect(monthYear("2025-06-11")).toBe("Jun 2025");
  });
});
