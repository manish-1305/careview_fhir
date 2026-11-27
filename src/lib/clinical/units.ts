export type UnitSystem = "metric" | "us";

/** Quantities that change with the unit system; everything else (mmHg, /min, %, kg/m²) is universal. */
export type Dimension = "temperature" | "mass" | "length" | "none";

export function convert(value: number, dimension: Dimension, system: UnitSystem): number {
  if (system === "metric") return value;
  switch (dimension) {
    case "temperature":
      return (value * 9) / 5 + 32;
    case "mass":
      return value * 2.2046226218;
    case "length":
      return value / 2.54;
    default:
      return value;
  }
}

export function unitLabel(dimension: Dimension, metricUnit: string, system: UnitSystem): string {
  if (system === "metric") return metricUnit;
  switch (dimension) {
    case "temperature":
      return "°F";
    case "mass":
      return "lb";
    case "length":
      return "in";
    default:
      return metricUnit;
  }
}

/** 167.5 cm → 5′ 6″ (US display for height). */
export function feetAndInches(cm: number): string {
  const totalInches = Math.round(cm / 2.54);
  return `${Math.floor(totalInches / 12)}′ ${totalInches % 12}″`;
}

/** Normalise an incoming FHIR Quantity to the metric unit used internally. */
export function toMetric(value: number, ucum: string | undefined, dimension: Dimension): number {
  const unit = (ucum ?? "").toLowerCase();
  if (dimension === "temperature" && (unit === "[degf]" || unit === "°f" || unit === "degf")) return ((value - 32) * 5) / 9;
  if (dimension === "mass" && (unit === "[lb_av]" || unit === "lb" || unit === "lbs")) return value / 2.2046226218;
  if (dimension === "mass" && unit === "g") return value / 1000;
  if (dimension === "length" && (unit === "[in_i]" || unit === "in")) return value * 2.54;
  if (dimension === "length" && unit === "m") return value * 100;
  return value;
}
