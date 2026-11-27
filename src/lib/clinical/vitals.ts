import type { Coding, Observation, Quantity } from "fhir/r4";
import { toMetric, type Dimension } from "./units";

export type VitalKind = "bp" | "heartRate" | "respRate" | "temperature" | "spo2" | "weight" | "height" | "bmi";

export type FlagLevel = "warning" | "serious" | "critical";
export interface VitalFlag {
  level: FlagLevel;
  label: string;
}

export interface VitalDef {
  kind: VitalKind;
  label: string;
  /** LOINC codes that identify this vital (matched against ANY coding on the Observation). */
  loinc: string[];
  /** Metric unit used internally and for display in metric mode. */
  unit: string;
  dimension: Dimension;
  decimals: number;
  /** Typical adult range, drawn as a band on the chart (metric units). */
  band?: [number, number];
  /** Flag a value outside typical adult ranges (metric units). BP gets (systolic, diastolic). */
  flag?: (value: number, value2?: number) => VitalFlag | null;
}

const bpFlag = (sys: number, dia?: number): VitalFlag | null => {
  const d = dia ?? 0;
  if (sys >= 180 || d >= 120) return { level: "critical", label: "Hypertensive crisis" };
  if (sys >= 140 || d >= 90) return { level: "serious", label: "Stage 2 hypertension" };
  if (sys >= 130 || d >= 80) return { level: "warning", label: "Stage 1 hypertension" };
  if (sys >= 120) return { level: "warning", label: "Elevated" };
  if (sys < 90 || (dia !== undefined && d < 60)) return { level: "warning", label: "Low" };
  return null;
};

const rangeFlag =
  (low: number, high: number, critLow: number, critHigh: number, words: [string, string] = ["Low", "High"]) =>
  (value: number): VitalFlag | null => {
    if (value < critLow) return { level: "critical", label: `Very ${words[0].toLowerCase()}` };
    if (value > critHigh) return { level: "critical", label: `Very ${words[1].toLowerCase()}` };
    if (value < low) return { level: "warning", label: words[0] };
    if (value > high) return { level: "warning", label: words[1] };
    return null;
  };

/**
 * Display order = clinical convention (BP, HR, RR, Temp, SpO2, then body measures).
 * Ranges are common adult reference values (ACC/AHA 2017 for BP, WHO for BMI), used
 * only to point out readings "outside the typical adult range", never as a diagnosis.
 */
export const VITALS: VitalDef[] = [
  {
    kind: "bp",
    label: "Blood pressure",
    loinc: ["85354-9", "55284-4", "8480-6", "8462-4"],
    unit: "mmHg",
    dimension: "none",
    decimals: 0,
    flag: bpFlag,
  },
  {
    kind: "heartRate",
    label: "Heart rate",
    loinc: ["8867-4"],
    unit: "/min",
    dimension: "none",
    decimals: 0,
    band: [60, 100],
    flag: rangeFlag(60, 100, 40, 130),
  },
  {
    kind: "respRate",
    label: "Respiratory rate",
    loinc: ["9279-1"],
    unit: "/min",
    dimension: "none",
    decimals: 0,
    band: [12, 20],
    flag: rangeFlag(12, 20, 8, 30),
  },
  {
    kind: "temperature",
    label: "Temperature",
    loinc: ["8310-5", "8331-1"],
    unit: "°C",
    dimension: "temperature",
    decimals: 1,
    band: [36.1, 37.2],
    flag: (c) => {
      if (c < 35) return { level: "critical", label: "Hypothermia" };
      if (c >= 39.5) return { level: "serious", label: "High fever" };
      if (c >= 38) return { level: "warning", label: "Fever" };
      return null;
    },
  },
  {
    kind: "spo2",
    label: "Oxygen saturation",
    loinc: ["59408-5", "2708-6"],
    unit: "%",
    dimension: "none",
    decimals: 0,
    band: [95, 100],
    flag: (v) => {
      if (v < 90) return { level: "critical", label: "Very low" };
      if (v < 95) return { level: "warning", label: "Low" };
      return null;
    },
  },
  {
    kind: "weight",
    label: "Weight",
    loinc: ["29463-7"],
    unit: "kg",
    dimension: "mass",
    decimals: 1,
  },
  {
    kind: "height",
    label: "Height",
    loinc: ["8302-2"],
    unit: "cm",
    dimension: "length",
    decimals: 1,
  },
  {
    kind: "bmi",
    label: "BMI",
    loinc: ["39156-5"],
    unit: "kg/m²",
    dimension: "none",
    decimals: 1,
    band: [18.5, 24.9],
    flag: (v) => {
      if (v >= 40) return { level: "critical", label: "Severe obesity" };
      if (v >= 30) return { level: "serious", label: "Obese" };
      if (v >= 25) return { level: "warning", label: "Overweight" };
      if (v < 18.5) return { level: "warning", label: "Underweight" };
      return null;
    },
  },
];

export const VITAL_BY_KIND = Object.fromEntries(VITALS.map((v) => [v.kind, v])) as Record<VitalKind, VitalDef>;

/**
 * The brief's query, plus the codes this server actually uses:
 * - 85354-9: every blood pressure here is a BP *panel* with systolic/diastolic components.
 *   The brief's 55284-4 matches nothing on this server, so without this the BP chart is always empty.
 * - 8480-6 / 8462-4: stand-alone systolic/diastolic observations, if a server stores them that way.
 */
export const BRIEF_VITAL_CODES = ["8867-4", "8310-5", "9279-1", "59408-5", "8302-2", "29463-7", "39156-5", "55284-4"];
export const EXTRA_VITAL_CODES = ["85354-9", "8480-6", "8462-4"];

export function vitalsSearchPath(patientId: string): string {
  const codes = [...BRIEF_VITAL_CODES, ...EXTRA_VITAL_CODES].join(",");
  return `Observation?subject=Patient/${encodeURIComponent(patientId)}&code=${codes}&_count=500`;
}

export interface VitalReading {
  id: string;
  kind: VitalKind;
  /** ms since epoch */
  time: number;
  iso: string;
  /** Metric value; systolic for BP. */
  value: number;
  /** Diastolic for BP. */
  value2?: number;
  encounter?: string;
}

const SYSTOLIC = "8480-6";
const DIASTOLIC = "8462-4";

const hasCode = (codings: Coding[] | undefined, codes: string[]) =>
  (codings ?? []).some((c) => c.code && codes.includes(c.code));

function effectiveTime(o: Observation): string | undefined {
  return o.effectiveDateTime ?? o.effectivePeriod?.start ?? o.effectiveInstant ?? o.issued;
}

function quantity(q: Quantity | undefined, dimension: Dimension): number | undefined {
  if (typeof q?.value !== "number") return undefined;
  return toMetric(q.value, q.code ?? q.unit, dimension);
}

/** Turns Observations into vital readings, matching LOINC codes on any coding. */
export function parseVitals(observations: Observation[]): VitalReading[] {
  const readings: VitalReading[] = [];
  // Stand-alone systolic/diastolic get merged into one BP reading per timestamp.
  const looseBp = new Map<string, { sys?: number; dia?: number; iso: string; id: string; encounter?: string }>();

  for (const o of observations) {
    if (o.status === "entered-in-error" || o.status === "cancelled") continue;
    const iso = effectiveTime(o);
    if (!iso) continue;
    const time = Date.parse(iso);
    if (Number.isNaN(time)) continue;
    const codings = o.code?.coding;
    const encounter = o.encounter?.reference;

    // BP panel with components
    if (hasCode(codings, ["85354-9", "55284-4"])) {
      const comp = (code: string) =>
        quantity(o.component?.find((c) => hasCode(c.code?.coding, [code]))?.valueQuantity, "none");
      const sys = comp(SYSTOLIC);
      const dia = comp(DIASTOLIC);
      if (sys !== undefined || dia !== undefined) {
        readings.push({ id: o.id ?? iso, kind: "bp", time, iso, value: sys ?? NaN, value2: dia, encounter });
      }
      continue;
    }
    if (hasCode(codings, [SYSTOLIC, DIASTOLIC])) {
      const entry = looseBp.get(iso) ?? { iso, id: o.id ?? iso, encounter };
      const v = quantity(o.valueQuantity, "none");
      if (hasCode(codings, [SYSTOLIC])) entry.sys = v;
      else entry.dia = v;
      looseBp.set(iso, entry);
      continue;
    }

    const def = VITALS.find((d) => d.kind !== "bp" && hasCode(codings, d.loinc));
    if (!def) continue;
    const value = quantity(o.valueQuantity, def.dimension);
    if (value === undefined) continue;
    readings.push({ id: o.id ?? `${def.kind}-${iso}`, kind: def.kind, time, iso, value, encounter });
  }

  for (const bp of looseBp.values()) {
    readings.push({
      id: bp.id,
      kind: "bp",
      time: Date.parse(bp.iso),
      iso: bp.iso,
      value: bp.sys ?? NaN,
      value2: bp.dia,
      encounter: bp.encounter,
    });
  }
  return readings.sort((a, b) => a.time - b.time);
}

export function readingsByKind(readings: VitalReading[]): Record<VitalKind, VitalReading[]> {
  const out = Object.fromEntries(VITALS.map((v) => [v.kind, [] as VitalReading[]])) as Record<VitalKind, VitalReading[]>;
  for (const r of readings) out[r.kind].push(r);
  return out;
}

export interface Visit {
  key: string;
  time: number;
  iso: string;
  readings: Partial<Record<VitalKind, VitalReading>>;
}

/** Groups readings into visits (same encounter, or same timestamp) for the flowsheet; newest first. */
export function groupVisits(readings: VitalReading[]): Visit[] {
  const visits = new Map<string, Visit>();
  for (const r of readings) {
    const key = r.encounter ?? r.iso;
    const visit = visits.get(key) ?? { key, time: r.time, iso: r.iso, readings: {} };
    visit.time = Math.min(visit.time, r.time);
    if (visit.time === r.time) visit.iso = r.iso;
    const existing = visit.readings[r.kind];
    if (!existing || r.time >= existing.time) visit.readings[r.kind] = r;
    visits.set(key, visit);
  }
  return [...visits.values()].sort((a, b) => b.time - a.time);
}

/** Age in whole years at a given moment (null if birth date is missing/partial). */
export function ageAt(birthDate: string | undefined, time: number): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate ?? "");
  if (!m) return null;
  const at = new Date(time);
  let age = at.getUTCFullYear() - Number(m[1]);
  const beforeBirthday =
    at.getUTCMonth() + 1 < Number(m[2]) || (at.getUTCMonth() + 1 === Number(m[2]) && at.getUTCDate() < Number(m[3]));
  if (beforeBirthday) age -= 1;
  return age;
}

/** Flags use adult ranges, so they're only applied to readings taken at age 18+. */
export function flagReading(reading: VitalReading, birthDate: string | undefined): VitalFlag | null {
  const def = VITAL_BY_KIND[reading.kind];
  if (!def.flag) return null;
  const age = ageAt(birthDate, reading.time);
  if (age === null || age < 18) return null;
  if (reading.kind === "bp") {
    if (Number.isNaN(reading.value)) return null;
    return def.flag(reading.value, reading.value2);
  }
  return def.flag(reading.value);
}

export const RANGE_PRESETS = [
  { id: "1y", label: "1Y", years: 1 },
  { id: "3y", label: "3Y", years: 3 },
  { id: "5y", label: "5Y", years: 5 },
  { id: "all", label: "All", years: null },
] as const;
export type RangeId = (typeof RANGE_PRESETS)[number]["id"];

/** Ranges are anchored to the latest reading, not today: a patient last seen in 2025 still has a useful "1Y". */
export function rangeStart(readings: VitalReading[], range: RangeId): number | null {
  const preset = RANGE_PRESETS.find((p) => p.id === range);
  if (!preset?.years || readings.length === 0) return null;
  const latest = readings[readings.length - 1].time;
  const d = new Date(latest);
  d.setUTCFullYear(d.getUTCFullYear() - preset.years);
  return d.getTime();
}
