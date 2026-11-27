import { formatFhirDate } from "@/lib/patient/format";
import { convert, feetAndInches, unitLabel, type UnitSystem } from "./units";
import type { VitalDef, VitalReading } from "./vitals";

function decimals(def: VitalDef, system: UnitSystem): number {
  if (system === "us" && def.dimension === "length") return 1;
  return def.decimals;
}

function fixed(value: number | undefined, places: number): string {
  if (value === undefined || Number.isNaN(value)) return "—";
  return value.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places });
}

/** Value converted to the display unit system (for charts). */
export function chartValue(def: VitalDef, metric: number | undefined, system: UnitSystem): number | undefined {
  if (metric === undefined || Number.isNaN(metric)) return undefined;
  const value = convert(metric, def.dimension, system);
  const p = 10 ** decimals(def, system);
  return Math.round(value * p) / p;
}

/** "102/66", "39.1", "5′ 6″" */
export function displayValue(def: VitalDef, reading: VitalReading, system: UnitSystem): string {
  if (def.kind === "bp") return `${fixed(reading.value, 0)}/${fixed(reading.value2, 0)}`;
  if (def.kind === "height" && system === "us") return feetAndInches(reading.value);
  return fixed(chartValue(def, reading.value, system), decimals(def, system));
}

export function displayUnit(def: VitalDef, system: UnitSystem): string {
  if (def.kind === "height" && system === "us") return "";
  return unitLabel(def.dimension, def.unit, system);
}

/** Axis/tooltip unit, always a plain unit (inches rather than feet+inches). */
export function axisUnit(def: VitalDef, system: UnitSystem): string {
  return unitLabel(def.dimension, def.unit, system);
}

export function formatNumber(def: VitalDef, value: number | undefined, system: UnitSystem): string {
  return fixed(value, decimals(def, system));
}

/** Change since the previous reading: "+1.2 kg", "−4 mmHg" (systolic for BP). */
export function displayDelta(
  def: VitalDef,
  latest: VitalReading,
  previous: VitalReading | undefined,
  system: UnitSystem,
): { text: string; direction: "up" | "down" | "flat" } | null {
  if (!previous) return null;
  const a = chartValue(def, latest.value, system);
  const b = chartValue(def, previous.value, system);
  if (a === undefined || b === undefined) return null;
  const diff = a - b;
  const places = decimals(def, system);
  if (Math.abs(diff) < 10 ** -places / 2) return { text: "No change", direction: "flat" };
  const sign = diff > 0 ? "+" : "−";
  const unit = axisUnit(def, system);
  return {
    text: `${sign}${fixed(Math.abs(diff), places)}${unit.startsWith("/") || unit === "%" ? "" : " "}${unit}`,
    direction: diff > 0 ? "up" : "down",
  };
}

export function readingDate(iso: string): string {
  return formatFhirDate(iso.slice(0, 10)) ?? iso;
}
