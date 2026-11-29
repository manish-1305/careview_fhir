import type { Condition, Medication, MedicationRequest, Observation } from "fhir/r4";
import { describe, expect, it } from "vitest";
import { parseConditions, splitSemanticTag } from "./conditions";
import { describeDosage, parseMedications } from "./medications";
import {
  countFlaggedLabs,
  displayUnit,
  flagLab,
  formatLabValue,
  formatRange,
  labsSearchPath,
  parseLabs,
  referenceRange,
} from "./labs";
import { niceScale } from "./scale";
import { convert, feetAndInches, toMetric } from "./units";
import {
  ageAt,
  flagReading,
  groupVisits,
  parseVitals,
  rangeStart,
  readingsByKind,
  vitalsSearchPath,
  type VitalReading,
} from "./vitals";

const loinc = (code: string, display = code) => ({ system: "http://loinc.org", code, display });
const obs = (id: string, codes: string[], when: string, extra: Partial<Observation> = {}): Observation => ({
  resourceType: "Observation",
  id,
  status: "final",
  code: { coding: codes.map((c) => loinc(c)) },
  effectiveDateTime: when,
  encounter: { reference: `Encounter/${when.slice(0, 10)}` },
  ...extra,
});
const qty = (value: number, unit: string) => ({ valueQuantity: { value, unit, code: unit } });

// Shapes copied from the challenge server's Synthea data.
const observations: Observation[] = [
  obs("bp1", ["85354-9"], "2025-09-10T10:00:00+05:30", {
    component: [
      { code: { coding: [loinc("8462-4")] }, valueQuantity: { value: 66, unit: "mm[Hg]" } },
      { code: { coding: [loinc("8480-6")] }, valueQuantity: { value: 102, unit: "mm[Hg]" } },
    ],
  }),
  obs("hr1", ["8867-4"], "2025-09-10T10:00:00+05:30", qty(95, "/min")),
  obs("spo2", ["2708-6", "59408-5"], "2020-12-31T09:00:00+05:30", qty(78.99, "%")),
  obs("temp", ["8310-5", "8331-1"], "2020-12-31T09:00:00+05:30", qty(39.131, "Cel")),
  obs("wt-lb", ["29463-7"], "2024-01-01T09:00:00Z", qty(220.46226218, "[lb_av]")),
  obs("err", ["8867-4"], "2024-01-01T09:00:00Z", { ...qty(300, "/min"), status: "entered-in-error" }),
  obs("loose-s", ["8480-6"], "2023-05-05T08:00:00Z", qty(150, "mm[Hg]")),
  obs("loose-d", ["8462-4"], "2023-05-05T08:00:00Z", qty(95, "mm[Hg]")),
  obs("other", ["4548-4"], "2023-05-05T08:00:00Z", qty(6.1, "%")),
];

describe("vitals parsing", () => {
  const readings = parseVitals(observations);
  const by = readingsByKind(readings);

  it("asks the server for the brief's codes plus the BP panel code it actually uses", () => {
    const path = vitalsSearchPath("p1");
    expect(path).toContain("subject=Patient/p1");
    for (const code of ["8867-4", "8310-5", "9279-1", "59408-5", "8302-2", "29463-7", "39156-5", "55284-4", "85354-9"]) {
      expect(path).toContain(code);
    }
  });

  it("reads systolic/diastolic from BP panel components", () => {
    expect(by.bp.find((r) => r.id === "bp1")).toMatchObject({ value: 102, value2: 66 });
  });

  it("merges stand-alone systolic + diastolic observations into one BP reading", () => {
    expect(by.bp.find((r) => r.iso === "2023-05-05T08:00:00Z")).toMatchObject({ value: 150, value2: 95 });
  });

  it("matches a vital on any coding (SpO2 is listed second)", () => {
    expect(by.spo2).toHaveLength(1);
    expect(by.temperature[0].value).toBeCloseTo(39.131);
  });

  it("converts non-metric quantities and skips errors / unrelated codes", () => {
    expect(by.weight[0].value).toBeCloseTo(100, 5);
    expect(by.heartRate.map((r) => r.value)).toEqual([95]);
    expect(readings.some((r) => r.id === "other")).toBe(false);
  });

  it("sorts readings oldest → newest and groups visits newest first", () => {
    expect(readings[0].time).toBeLessThan(readings[readings.length - 1].time);
    const visits = groupVisits(readings);
    expect(visits[0].readings.bp?.value).toBe(102);
    expect(visits[0].readings.heartRate?.value).toBe(95);
  });
});

describe("flags", () => {
  const at = (kind: VitalReading["kind"], value: number, value2?: number, iso = "2025-01-01T00:00:00Z"): VitalReading => ({
    id: "x",
    kind,
    time: Date.parse(iso),
    iso,
    value,
    value2,
  });
  const adult = "1958-06-04";

  it("classifies blood pressure (ACC/AHA)", () => {
    expect(flagReading(at("bp", 118, 76), adult)).toBeNull();
    expect(flagReading(at("bp", 124, 78), adult)?.label).toBe("Elevated");
    expect(flagReading(at("bp", 132, 70), adult)?.label).toBe("Stage 1 hypertension");
    expect(flagReading(at("bp", 120, 92), adult)?.label).toBe("Stage 2 hypertension");
    expect(flagReading(at("bp", 185, 100), adult)?.level).toBe("critical");
  });

  it("flags other vitals outside typical adult ranges", () => {
    expect(flagReading(at("spo2", 79), adult)).toMatchObject({ level: "critical" });
    expect(flagReading(at("temperature", 39.1), adult)?.label).toBe("Fever");
    expect(flagReading(at("heartRate", 72), adult)).toBeNull();
    expect(flagReading(at("bmi", 27.7), adult)?.label).toBe("Overweight");
    expect(flagReading(at("weight", 120), adult)).toBeNull();
  });

  it("never applies adult ranges to readings taken in childhood", () => {
    expect(flagReading(at("heartRate", 120, undefined, "2020-01-01T00:00:00Z"), "2017-10-06")).toBeNull();
    expect(flagReading(at("heartRate", 120, undefined, "2020-01-01T00:00:00Z"), undefined)).toBeNull();
  });

  it("computes age at a reading", () => {
    expect(ageAt("2000-06-15", Date.parse("2018-06-14T00:00:00Z"))).toBe(17);
    expect(ageAt("2000-06-15", Date.parse("2018-06-15T00:00:00Z"))).toBe(18);
  });

  it("anchors range presets to the latest reading", () => {
    const rs = [at("heartRate", 70, undefined, "2020-01-01T00:00:00Z"), at("heartRate", 70, undefined, "2025-09-10T00:00:00Z")];
    expect(new Date(rangeStart(rs, "1y")!).toISOString().slice(0, 10)).toBe("2024-09-10");
    expect(rangeStart(rs, "all")).toBeNull();
  });
});

describe("chart scale", () => {
  it("uses round steps that cover the values and the band", () => {
    expect(niceScale([63, 142, 87], [60, 100], 8)).toEqual({ domain: [50, 150], ticks: [50, 75, 100, 125, 150] });
    const bp = niceScale([66, 127, 80, 120], undefined, 8);
    expect(bp.ticks.every((t) => t % 20 === 0)).toBe(true);
  });
  it("widens a flat series so it isn't drawn on the axis edge", () => {
    const { domain } = niceScale([77.7, 77.7], undefined, 8);
    expect(domain[0]).toBeLessThan(74);
    expect(domain[1]).toBeGreaterThan(81);
  });
  it("never goes past a physical maximum (SpO2 ≤ 100 %)", () => {
    const { domain, ticks } = niceScale([79], [95, 100], 10, 100);
    expect(domain[1]).toBe(100);
    expect(Math.max(...ticks)).toBe(100);
  });
});

describe("units", () => {
  it("converts metric to US", () => {
    expect(convert(37, "temperature", "us")).toBeCloseTo(98.6);
    expect(convert(100, "mass", "us")).toBeCloseTo(220.46, 1);
    expect(convert(254, "length", "us")).toBeCloseTo(100);
    expect(convert(120, "none", "us")).toBe(120);
    expect(feetAndInches(167.5)).toBe("5′ 6″");
    expect(toMetric(98.6, "[degF]", "temperature")).toBeCloseTo(37);
  });
});

describe("conditions", () => {
  const cond = (id: string, text: string, status: string, onset: string, abatement?: string): Condition => ({
    resourceType: "Condition",
    id,
    subject: { reference: "Patient/p1" },
    clinicalStatus: { coding: [{ code: status }] },
    verificationStatus: { coding: [{ code: "confirmed" }] },
    code: { coding: [{ system: "http://snomed.info/sct", code: id, display: text }], text },
    onsetDateTime: onset,
    abatementDateTime: abatement,
  });

  it("strips SNOMED semantic tags into a type, keeps other parentheses", () => {
    expect(splitSemanticTag("Hyperlipidemia (disorder)")).toEqual({ name: "Hyperlipidemia", tag: "disorder" });
    expect(splitSemanticTag("Hepatitis (type B)")).toEqual({ name: "Hepatitis (type B)" });
    expect(splitSemanticTag("Joint pain")).toEqual({ name: "Joint pain" });
  });

  it("parses status, type and sorts newest onset first", () => {
    const items = parseConditions([
      cond("a", "Hyperlipidemia (disorder)", "active", "2017-07-26T00:00:00Z"),
      cond("b", "Viral sinusitis (disorder)", "resolved", "2025-05-18T00:00:00Z", "2025-06-11T00:00:00Z"),
      cond("c", "Medication review due (situation)", "active", "2022-08-24T00:00:00Z"),
      cond("d", "Full-time employment (finding)", "active", "2017-01-01T00:00:00Z"),
    ]);
    expect(items.map((i) => i.id)).toEqual(["b", "c", "a", "d"]);
    expect(items.find((i) => i.id === "a")).toMatchObject({ name: "Hyperlipidemia", type: "disorder", active: true });
    expect(items.find((i) => i.id === "b")).toMatchObject({ active: false, abatement: "2025-06-11T00:00:00Z" });
    expect(items.find((i) => i.id === "c")?.type).toBe("situation");
    expect(items.find((i) => i.id === "d")?.type).toBe("finding");
  });
});

describe("medications", () => {
  const rx = (id: string, status: MedicationRequest["status"], authoredOn: string, extra: Partial<MedicationRequest>): MedicationRequest => ({
    resourceType: "MedicationRequest",
    id,
    status,
    intent: "order",
    subject: { reference: "Patient/p1" },
    authoredOn,
    ...extra,
  });
  const simva = {
    medicationCodeableConcept: {
      coding: [{ system: "http://www.nlm.nih.gov/research/umls/rxnorm", code: "314231", display: "Simvastatin 10 MG Oral Tablet" }],
      text: "Simvastatin 10 MG Oral Tablet",
    },
    reasonReference: [{ reference: "Condition/x", display: "Hyperlipidemia (disorder)" }],
    dosageInstruction: [{ timing: { repeat: { frequency: 1, period: 1, periodUnit: "d" as const } } }],
  };
  const medication: Medication = {
    resourceType: "Medication",
    id: "m1",
    code: { coding: [{ system: "http://www.nlm.nih.gov/research/umls/rxnorm", code: "999", display: "Amoxicillin 500 MG" }], text: "Amoxicillin 500 MG" },
  };

  const groups = parseMedications(
    [
      rx("1", "completed", "2023-09-06", simva),
      rx("2", "active", "2025-09-17", simva),
      rx("3", "completed", "2024-09-05", simva),
      rx("4", "completed", "2024-09-18", { medicationReference: { reference: "Medication/m1" } }),
      rx("5", "active", "2017-06-20", { medicationCodeableConcept: { text: "Naproxen sodium 220 MG Oral Tablet" } }),
    ],
    [medication],
  );

  it("groups repeat orders of the same drug and rolls up status", () => {
    const s = groups.find((g) => g.name.startsWith("Simvastatin"))!;
    expect(s.orders).toHaveLength(3);
    expect(s).toMatchObject({ active: true, status: "active", firstOrdered: "2023-09-06", lastOrdered: "2025-09-17" });
    expect(s.reasons).toEqual(["Hyperlipidemia"]);
    expect(s.frequency).toBe("1× per day");
  });

  it("resolves medicationReference via the included Medication", () => {
    expect(groups.find((g) => g.name === "Amoxicillin 500 MG")?.status).toBe("completed");
  });

  it("sorts active medications first, newest first", () => {
    expect(groups.map((g) => g.name)).toEqual([
      "Simvastatin 10 MG Oral Tablet",
      "Naproxen sodium 220 MG Oral Tablet",
      "Amoxicillin 500 MG",
    ]);
  });

  it("describes dosage timing", () => {
    expect(describeDosage({ timing: { repeat: { frequency: 2, period: 1, periodUnit: "d" } } })).toBe("2× per day");
    expect(describeDosage({ timing: { repeat: { frequency: 1, period: 6, periodUnit: "h" } } })).toBe("every 6 hours");
    expect(describeDosage({ asNeededBoolean: true })).toBe("as needed");
    expect(describeDosage({ text: "Take with food" })).toBe("Take with food");
    expect(describeDosage(undefined)).toBeUndefined();
  });
});

describe("lab results", () => {
  const lab = (id: string, code: string, when: string, extra: Partial<Observation>): Observation => ({
    resourceType: "Observation",
    id,
    status: "final",
    category: [{ coding: [{ code: "laboratory" }] }],
    code: { coding: [loinc(code, `LOINC ${code}`)] },
    effectiveDateTime: when,
    ...extra,
  });
  // Shapes copied from the challenge server's Synthea data.
  const labs = parseLabs([
    lab("ldl-old", "18262-6", "2016-09-17T10:00:00Z", qty(182.4, "mg/dL")),
    lab("ldl-new", "18262-6", "2025-09-17T10:00:00Z", qty(118.6, "mg/dL")),
    lab("a1c", "4548-4", "2025-09-17T10:00:00Z", qty(6.1, "%")),
    lab("hb", "718-7", "2025-09-10T10:00:00Z", qty(12.4, "g/dL")),
    lab("flu", "80382-5", "2020-12-31T10:00:00Z", {
      valueCodeableConcept: { text: "Not detected (qualifier value)" },
    }),
    lab("covid", "94531-1", "2020-12-31T10:00:00Z", { valueCodeableConcept: { text: "Detected (qualifier value)" } }),
    lab("culture", "630-4", "2024-04-08T10:00:00Z", { valueString: "Greater than 100,000 CFU/mL Escherichia coli" }),
    lab("odd", "99999-9", "2024-04-08T10:00:00Z", qty(3, "mmol/L")),
    lab("err", "2093-3", "2024-04-08T10:00:00Z", { ...qty(999, "mg/dL"), status: "entered-in-error" }),
  ]);
  const byCode = Object.fromEntries(labs.map((t) => [t.code, t]));
  const adult = { birthDate: "1958-06-04", gender: "female" };
  const latestFlag = (code: string, patient = adult) => {
    const t = byCode[code];
    return flagLab(t, t.results[t.results.length - 1], patient);
  };

  it("asks for the laboratory category for one patient", () => {
    expect(labsSearchPath("p1")).toBe("Observation?subject=Patient/p1&category=laboratory&_count=500");
  });

  it("groups results per test, oldest first, in panel order", () => {
    expect(labs.map((t) => t.code)).toEqual(["18262-6", "4548-4", "718-7", "630-4", "80382-5", "94531-1", "99999-9"]);
    expect(byCode["18262-6"].results.map((r) => r.value)).toEqual([182.4, 118.6]);
    expect(byCode["18262-6"].name).toBe("LDL cholesterol");
    expect(byCode["99999-9"]).toMatchObject({ name: "LOINC 99999-9", panel: "other" });
    expect(byCode["2093-3"]).toBeUndefined();
  });

  it("reads coded and free-text results, without SNOMED qualifiers", () => {
    expect(byCode["80382-5"].results[0].text).toBe("Not detected");
    expect(byCode["630-4"].results[0].text).toContain("Escherichia coli");
  });

  it("flags against typical adult ranges, sex-specific where they differ", () => {
    expect(latestFlag("18262-6")).toBeNull();
    const old = byCode["18262-6"].results[0];
    expect(flagLab(byCode["18262-6"], old, adult)).toEqual({ level: "warning", label: "High" });
    expect(latestFlag("4548-4")).toEqual({ level: "warning", label: "Prediabetes range" });
    // Hemoglobin 12.4 is normal for a woman, low for a man.
    expect(latestFlag("718-7")).toBeNull();
    expect(latestFlag("718-7", { ...adult, gender: "male" })).toEqual({ level: "warning", label: "Low" });
    expect(latestFlag("99999-9")).toBeNull();
  });

  it("flags detected infections at any age, numeric results only for adults", () => {
    expect(latestFlag("94531-1")).toEqual({ level: "warning", label: "Detected" });
    expect(latestFlag("80382-5")).toBeNull();
    const child = { birthDate: "2017-10-06", gender: "male" };
    expect(latestFlag("94531-1", child)).toEqual({ level: "warning", label: "Detected" });
    expect(latestFlag("4548-4", child)).toBeNull();
    expect(countFlaggedLabs(labs, adult)).toBe(2);
  });

  it("prefers the server's own reference range and interpretation", () => {
    const [t] = parseLabs([
      lab("x", "2093-3", "2025-01-01T00:00:00Z", {
        ...qty(210, "mg/dL"),
        referenceRange: [{ low: { value: 100 }, high: { value: 220 } }],
      }),
    ]);
    expect(flagLab(t, t.results[0], adult)).toBeNull();
    expect(referenceRange(t.code, "female", t.results[0])).toEqual([100, 220]);
    const [u] = parseLabs([lab("y", "2093-3", "2025-01-01T00:00:00Z", { ...qty(150, "mg/dL"), interpretation: [{ coding: [{ code: "HH" }] }] })]);
    expect(flagLab(u, u.results[0], adult)).toEqual({ level: "critical", label: "Critically high" });
  });

  it("formats ranges, values and units for display", () => {
    expect(formatRange([70, 99], 0)).toBe("70–99");
    expect(formatRange([null, 200], 0)).toBe("< 200");
    expect(formatRange([40, null], 0)).toBe("≥ 40");
    expect(formatLabValue(4.56789)).toBe("4.57");
    expect(formatLabValue(303.65)).toBe("304");
    expect(displayUnit("10*3/uL")).toBe("×10³/µL");
  });
});
