import type { HumanName, Patient } from "fhir/r4";

/**
 * The name to show for a patient: the official one if there is one, then the
 * usual one, then any current name (not old/maiden), then whatever comes first.
 */
export function pickName(patient: Patient | undefined): HumanName | undefined {
  const names = patient?.name ?? [];
  return (
    names.find((n) => n.use === "official") ??
    names.find((n) => n.use === "usual") ??
    names.find((n) => n.use !== "old" && n.use !== "maiden") ??
    names[0]
  );
}

export function formatHumanName(name: HumanName | undefined): string {
  if (!name) return "";
  const parts = [...(name.given ?? []), name.family ?? ""].map((part) => part.trim()).filter(Boolean);
  if (parts.length > 0) return parts.join(" ");
  return name.text?.trim() ?? "";
}

export const UNNAMED = "Unnamed patient";

export function displayName(patient: Patient | undefined): string {
  return formatHumanName(pickName(patient)) || UNNAMED;
}

export function initials(patient: Patient | undefined): string {
  const name = pickName(patient);
  const first = name?.given?.[0]?.trim()?.[0] ?? "";
  const last = name?.family?.trim()?.[0] ?? "";
  const letters = `${first}${last}`.toUpperCase();
  return letters || "?";
}

/** The patient's Medical Record Number (identifier typed v2-0203 "MR"), if any. */
export function medicalRecordNumber(patient: Patient | undefined): string | null {
  const mrn = patient?.identifier?.find((id) => id.type?.coding?.some((coding) => coding.code === "MR"));
  return mrn?.value ?? null;
}

export const GENDER_LABELS: Record<string, string> = {
  male: "Male",
  female: "Female",
  other: "Other",
  unknown: "Unknown",
};

export function displayGender(gender: string | undefined): string {
  if (!gender) return "Not recorded";
  return GENDER_LABELS[gender] ?? gender;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Today's date in the user's time zone, as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * FHIR birthDate can be YYYY, YYYY-MM or YYYY-MM-DD. Returns a readable date
 * ("4 Jun 1958") or null if the value is missing or malformed.
 */
export function formatFhirDate(value: string | undefined): string | null {
  if (!value) return null;
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value);
  if (!match) return null;
  const [, y, m, d] = match;
  if (!m) return y;
  const month = MONTHS[Number(m) - 1];
  if (!month) return null;
  if (!d) return `${month} ${y}`;
  return `${Number(d)} ${month} ${y}`;
}

type AgeUnit = "year" | "month" | "day";

/**
 * Age from a full YYYY-MM-DD birth date, in the unit clinicians use:
 * years from age 2, months under 2, days under 1 month. Null for partial or future dates.
 */
export function computeAge(birthDate: string | undefined, now: Date = new Date()): { value: number; unit: AgeUnit } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate ?? "");
  if (!match) return null;
  const [by, bm, bd] = match.slice(1).map(Number);
  const ty = now.getFullYear();
  const tm = now.getMonth() + 1;
  const td = now.getDate();

  let months = (ty - by) * 12 + (tm - bm);
  if (td < bd) months -= 1;
  if (months < 0) return null;
  if (months >= 24) return { value: Math.floor(months / 12), unit: "year" };
  if (months >= 1) return { value: months, unit: "month" };

  const days = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(by, bm - 1, bd)) / 86_400_000);
  return days >= 0 ? { value: days, unit: "day" } : null;
}

const SHORT_UNIT: Record<AgeUnit, string> = { year: "y", month: "mo", day: "d" };

/** Compact age for tables: "38 y", "11 mo", "6 d". */
export function formatAge(birthDate: string | undefined, now: Date = new Date()): string | null {
  const age = computeAge(birthDate, now);
  return age ? `${age.value} ${SHORT_UNIT[age.unit]}` : null;
}

/** Spelled-out age: "38 years", "1 month", "6 days". */
export function formatAgeLong(birthDate: string | undefined, now: Date = new Date()): string | null {
  const age = computeAge(birthDate, now);
  return age ? `${age.value} ${age.unit}${age.value === 1 ? "" : "s"}` : null;
}
