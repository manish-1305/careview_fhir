import type { Coding, Observation } from "fhir/r4";
import { ageAt, type VitalFlag } from "./vitals";

export type LabFlag = VitalFlag;

export type LabPanel = "lipids" | "diabetes" | "kidney" | "liver" | "blood" | "urine" | "infection" | "other";

/** Display order and names of the panels. */
export const LAB_PANELS: { id: LabPanel; label: string }[] = [
  { id: "lipids", label: "Lipids" },
  { id: "diabetes", label: "Diabetes" },
  { id: "kidney", label: "Kidney & electrolytes" },
  { id: "liver", label: "Liver" },
  { id: "blood", label: "Blood count" },
  { id: "urine", label: "Urinalysis" },
  { id: "infection", label: "Infection tests" },
  { id: "other", label: "Other" },
];

type Range = [low: number | null, high: number | null];

interface LabDef {
  name: string;
  panel: LabPanel;
  decimals?: number;
  /** Typical adult reference range, in the unit this server uses. Omitted when none is meaningful. */
  range?: Range;
  /** Sex-specific ranges, where they differ (blood count, creatinine). */
  female?: Range;
  male?: Range;
  /** Values past these are "very" low/high (serious), not just outside the range. */
  serious?: Range;
  /** Wording for the flag above the range, when "High" undersells or misstates it. */
  highLabel?: (value: number) => LabFlag | null;
}

/**
 * Lab tests seen on this server, by LOINC code. The server sends no referenceRange or
 * interpretation, so flags come from these common adult reference ranges (Mayo Clinic
 * Laboratories, NCEP ATP III for lipids, ADA for HbA1c). They only point out values
 * "outside the typical adult range"; a result's own referenceRange or interpretation,
 * when a server sends one, always wins.
 */
export const LAB_TESTS: Record<string, LabDef> = {
  // Lipids
  "2093-3": { name: "Total cholesterol", panel: "lipids", decimals: 0, range: [null, 200], serious: [null, 240] },
  "18262-6": { name: "LDL cholesterol", panel: "lipids", decimals: 0, range: [null, 130], serious: [null, 190] },
  "2085-9": { name: "HDL cholesterol", panel: "lipids", decimals: 0, range: [40, null] },
  "2571-8": { name: "Triglycerides", panel: "lipids", decimals: 0, range: [null, 150], serious: [null, 500] },
  // Diabetes
  "4548-4": {
    name: "HbA1c",
    panel: "diabetes",
    decimals: 1,
    range: [null, 5.7],
    highLabel: (v) =>
      v >= 6.5 ? { level: "serious", label: "Diabetes range" } : v >= 5.7 ? { level: "warning", label: "Prediabetes range" } : null,
  },
  "2339-0": { name: "Glucose", panel: "diabetes", decimals: 0, range: [70, 99], serious: [54, 200] },
  // Kidney & electrolytes
  "38483-4": { name: "Creatinine", panel: "kidney", decimals: 2, range: [0.59, 1.35], female: [0.59, 1.04], male: [0.74, 1.35], serious: [null, 2] },
  "33914-3": { name: "eGFR", panel: "kidney", decimals: 0, range: [60, null], serious: [30, null] },
  "6299-2": { name: "Urea nitrogen (BUN)", panel: "kidney", decimals: 0, range: [7, 20] },
  "2947-0": { name: "Sodium", panel: "kidney", decimals: 0, range: [135, 145], serious: [125, 155] },
  "6298-4": { name: "Potassium", panel: "kidney", decimals: 1, range: [3.5, 5.1], serious: [3, 6] },
  "2069-3": { name: "Chloride", panel: "kidney", decimals: 0, range: [98, 107] },
  "20565-8": { name: "CO₂ (bicarbonate)", panel: "kidney", decimals: 0, range: [22, 29] },
  "49765-1": { name: "Calcium", panel: "kidney", decimals: 1, range: [8.6, 10.3] },
  // Liver
  "1751-7": { name: "Albumin", panel: "liver", decimals: 1, range: [3.5, 5] },
  "2885-2": { name: "Total protein", panel: "liver", decimals: 1, range: [6, 8.3] },
  // Labelled g/L on this server, but the values are g/dL: no range rather than a wrong flag.
  "10834-0": { name: "Globulin", panel: "liver", decimals: 1 },
  "1975-2": { name: "Bilirubin, total", panel: "liver", decimals: 1, range: [null, 1.2] },
  "6768-6": { name: "Alkaline phosphatase", panel: "liver", decimals: 0, range: [44, 147] },
  "1742-6": { name: "ALT", panel: "liver", decimals: 0, range: [7, 55] },
  "1920-8": { name: "AST", panel: "liver", decimals: 0, range: [8, 48] },
  // Blood count
  "6690-2": { name: "White blood cells", panel: "blood", decimals: 1, range: [4.5, 11] },
  "789-8": { name: "Red blood cells", panel: "blood", decimals: 2, range: [3.92, 5.65], female: [3.92, 5.13], male: [4.35, 5.65] },
  "718-7": { name: "Hemoglobin", panel: "blood", decimals: 1, range: [11.6, 16.6], female: [11.6, 15], male: [13.2, 16.6], serious: [8, 20] },
  "4544-3": { name: "Hematocrit", panel: "blood", decimals: 1, range: [35.5, 48.6], female: [35.5, 44.9], male: [38.3, 48.6] },
  "787-2": { name: "MCV", panel: "blood", decimals: 0, range: [80, 100] },
  "785-6": { name: "MCH", panel: "blood", decimals: 1, range: [27, 33] },
  "786-4": { name: "MCHC", panel: "blood", decimals: 1, range: [32, 36] },
  "788-0": { name: "RDW", panel: "blood", decimals: 1, range: [39, 46] },
  "777-3": { name: "Platelets", panel: "blood", decimals: 0, range: [150, 450], serious: [50, 1000] },
  "32623-1": { name: "Mean platelet volume", panel: "blood", decimals: 1, range: [7.5, 11.5] },
  // Values on this server don't fit any published PDW range: shown, not flagged.
  "32207-3": { name: "Platelet distribution width", panel: "blood", decimals: 0 },
  // Urinalysis
  "5803-2": { name: "Urine pH", panel: "urine", decimals: 1, range: [4.5, 8] },
  "5811-5": { name: "Urine specific gravity", panel: "urine", decimals: 3, range: [1.005, 1.03] },
  "5792-7": { name: "Urine glucose", panel: "urine", decimals: 0 },
  "5804-0": { name: "Urine protein", panel: "urine", decimals: 0 },
  "5821-4": { name: "Urine white cells", panel: "urine", decimals: 0, range: [null, 5] },
  "13945-1": { name: "Urine red cells", panel: "urine", decimals: 0, range: [null, 3] },
  "5787-7": { name: "Urine epithelial cells", panel: "urine", decimals: 0 },
  "5799-2": { name: "Urine leukocyte esterase", panel: "urine" },
  "5794-3": { name: "Urine blood", panel: "urine" },
  "2514-8": { name: "Urine ketones", panel: "urine" },
  "5802-4": { name: "Urine nitrite", panel: "urine" },
  "8247-9": { name: "Urine mucus", panel: "urine" },
  "24124-0": { name: "Urine casts", panel: "urine" },
  "5769-5": { name: "Urine bacteria", panel: "urine" },
  "630-4": { name: "Urine culture", panel: "urine" },
  // Infection tests
  "80382-5": { name: "Influenza A antigen", panel: "infection" },
  "80383-3": { name: "Influenza B antigen", panel: "infection" },
  "94531-1": { name: "SARS-CoV-2 RNA", panel: "infection" },
  "88262-1": { name: "Blood culture (Gram positive panel)", panel: "infection" },
  // Other
  "32693-4": { name: "Lactate", panel: "other", decimals: 1, range: [0.5, 2.2] },
};

export function labsSearchPath(patientId: string): string {
  return `Observation?subject=Patient/${encodeURIComponent(patientId)}&category=laboratory&_count=500`;
}

export interface LabResult {
  id: string;
  /** ms since epoch */
  time: number;
  iso: string;
  value?: number;
  /** Qualitative result ("Not detected"), or a free-text one. */
  text?: string;
  unit?: string;
  /** The result's own range / interpretation, when the server sends them. */
  refRange?: Range;
  interpretation?: string;
}

export interface LabTest {
  code: string;
  name: string;
  /** Full LOINC name, for a tooltip. */
  fullName: string;
  panel: LabPanel;
  unit?: string;
  decimals?: number;
  /** Oldest first. */
  results: LabResult[];
}

function effectiveTime(o: Observation): string | undefined {
  return o.effectiveDateTime ?? o.effectivePeriod?.start ?? o.effectiveInstant ?? o.issued;
}

/** "Not detected (qualifier value)" -> "Not detected" */
export function cleanConceptText(text: string): string {
  return text.replace(/\s*\((qualifier value|finding)\)\s*$/i, "").trim();
}

const firstKnown = (codings: Coding[] | undefined) =>
  (codings ?? []).find((c) => c.code && LAB_TESTS[c.code]) ?? codings?.find((c) => c.code);

/** Groups lab Observations into one test per LOINC code, results oldest first; tests in panel order. */
export function parseLabs(observations: Observation[]): LabTest[] {
  const tests = new Map<string, LabTest>();

  for (const o of observations) {
    if (o.status === "entered-in-error" || o.status === "cancelled") continue;
    const iso = effectiveTime(o);
    const time = iso ? Date.parse(iso) : NaN;
    if (!iso || Number.isNaN(time)) continue;
    const coding = firstKnown(o.code?.coding);
    const code = coding?.code;
    if (!code) continue;

    const result: LabResult = { id: o.id ?? `${code}-${iso}`, time, iso };
    if (typeof o.valueQuantity?.value === "number") {
      result.value = o.valueQuantity.value;
      result.unit = o.valueQuantity.unit ?? o.valueQuantity.code;
    } else if (o.valueCodeableConcept) {
      const concept = o.valueCodeableConcept;
      const text = concept.text ?? concept.coding?.find((c) => c.display)?.display;
      if (text) result.text = cleanConceptText(text);
    } else if (typeof o.valueString === "string") {
      result.text = o.valueString;
    } else if (typeof o.valueBoolean === "boolean") {
      result.text = o.valueBoolean ? "Yes" : "No";
    }
    if (result.value === undefined && result.text === undefined) continue;

    const ref = o.referenceRange?.[0];
    if (ref && (typeof ref.low?.value === "number" || typeof ref.high?.value === "number")) {
      result.refRange = [ref.low?.value ?? null, ref.high?.value ?? null];
    }
    const interp = o.interpretation?.[0]?.coding?.[0]?.code;
    if (interp) result.interpretation = interp;

    const def = LAB_TESTS[code];
    const fullName = coding?.display ?? o.code.text ?? code;
    const test = tests.get(code) ?? {
      code,
      name: def?.name ?? fullName,
      fullName,
      panel: def?.panel ?? "other",
      decimals: def?.decimals,
      results: [],
    };
    test.unit ??= result.unit;
    test.results.push(result);
    tests.set(code, test);
  }

  const panelIndex = (p: LabPanel) => LAB_PANELS.findIndex((x) => x.id === p);
  const catalogIndex = Object.keys(LAB_TESTS);
  const order = (code: string) => {
    const i = catalogIndex.indexOf(code);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };

  return [...tests.values()]
    .map((t) => ({ ...t, results: t.results.sort((a, b) => a.time - b.time) }))
    .sort((a, b) => panelIndex(a.panel) - panelIndex(b.panel) || order(a.code) - order(b.code) || a.name.localeCompare(b.name));
}

/** The range used for this patient: the result's own, else the catalog's (sex-specific where known). */
export function referenceRange(code: string, gender: string | undefined, result?: LabResult): Range | undefined {
  if (result?.refRange) return result.refRange;
  const def = LAB_TESTS[code];
  if (!def) return undefined;
  if (gender === "female" && def.female) return def.female;
  if (gender === "male" && def.male) return def.male;
  return def.range;
}

const INTERPRETATION: Record<string, LabFlag> = {
  H: { level: "warning", label: "High" },
  L: { level: "warning", label: "Low" },
  HH: { level: "critical", label: "Critically high" },
  LL: { level: "critical", label: "Critically low" },
  A: { level: "warning", label: "Abnormal" },
  AA: { level: "critical", label: "Critically abnormal" },
  POS: { level: "warning", label: "Positive" },
  DET: { level: "warning", label: "Detected" },
};

const DETECTED = /\b(detected|positive)\b/i;
const NEGATED = /\b(not|non)[\s-]+(detected|positive)\b|\bnegative\b/i;

/**
 * Flags a result:
 * 1. the server's own interpretation, if any;
 * 2. qualitative results that read "Detected" / "Positive" (any age);
 * 3. numeric results outside the reference range, at age 18+ only (adult ranges).
 */
export function flagLab(
  test: Pick<LabTest, "code">,
  result: LabResult,
  patient: { birthDate?: string; gender?: string },
): LabFlag | null {
  if (result.interpretation) {
    const flag = INTERPRETATION[result.interpretation.toUpperCase()];
    if (flag) return flag;
    if (result.interpretation.toUpperCase() === "N") return null;
  }

  if (result.value === undefined) {
    const text = result.text ?? "";
    if (DETECTED.test(text) && !NEGATED.test(text)) {
      return { level: "warning", label: /positive/i.test(text) ? "Positive" : "Detected" };
    }
    return null;
  }

  const age = ageAt(patient.birthDate, result.time);
  if (age === null || age < 18) return null;

  const v = result.value;
  const def = LAB_TESTS[test.code];
  const [low, high] = referenceRange(test.code, patient.gender, result) ?? [null, null];
  const [seriousLow, seriousHigh] = (!result.refRange && def?.serious) || [null, null];

  if (high !== null && v >= high && def?.highLabel && !result.refRange) return def.highLabel(v);
  if (seriousHigh !== null && v >= seriousHigh) return { level: "serious", label: "Very high" };
  if (seriousLow !== null && v < seriousLow) return { level: "serious", label: "Very low" };
  // Upper limits are exclusive ("< 200"), lower limits inclusive ("≥ 40"), as the ranges are written.
  if (high !== null && (low === null ? v >= high : v > high)) return { level: "warning", label: "High" };
  if (low !== null && v < low) return { level: "warning", label: "Low" };
  return null;
}

/** Number of tests whose latest result is flagged (header summary chip). */
export function countFlaggedLabs(tests: LabTest[], patient: { birthDate?: string; gender?: string }): number {
  return tests.filter((t) => t.results.length && flagLab(t, t.results[t.results.length - 1], patient)).length;
}

/** "70–99", "< 200", "≥ 40" */
export function formatRange(range: Range | undefined, decimals?: number): string | null {
  if (!range) return null;
  const [low, high] = range;
  const f = (n: number) => formatLabValue(n, decimals);
  if (low !== null && high !== null) return `${f(low)}–${f(high)}`;
  if (high !== null) return `< ${f(high)}`;
  if (low !== null) return `≥ ${f(low)}`;
  return null;
}

export function formatLabValue(value: number, decimals?: number): string {
  const d = decimals ?? (Math.abs(value) >= 100 ? 0 : Math.abs(value) >= 10 ? 1 : 2);
  return value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: d });
}

/** UCUM-ish units made readable: "10*3/uL" -> "×10³/µL". */
export function displayUnit(unit: string | undefined): string {
  if (!unit) return "";
  return unit
    .replace("10*3", "×10³")
    .replace("10*6", "×10⁶")
    .replace("uL", "µL")
    .replace("/[HPF]", "/HPF")
    .replace("{nominal}", "");
}
