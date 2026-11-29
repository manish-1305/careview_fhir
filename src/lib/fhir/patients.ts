import type { Bundle, Patient } from "fhir/r4";
import { fhirFetch } from "./client";

export const PAGE_SIZE = 20;

/** Fields the patient list displays: name, gender, date of birth, MRN. */
const LIST_ELEMENTS = "name,gender,birthDate,identifier";

export const GENDER_FILTERS = [
  { id: "all", label: "All" },
  { id: "female", label: "Female" },
  { id: "male", label: "Male" },
  { id: "other", label: "Other" },
  { id: "unknown", label: "Unknown" },
] as const;
export type GenderFilter = (typeof GENDER_FILTERS)[number]["id"];

/** Age bands, as whole years: [min, max] inclusive (max null = no upper limit). */
export const AGE_BANDS = [
  { id: "any", label: "Any", min: null, max: null },
  { id: "under18", label: "Under 18", min: null, max: 17 },
  { id: "18-39", label: "18–39", min: 18, max: 39 },
  { id: "40-64", label: "40–64", min: 40, max: 64 },
  { id: "65plus", label: "65+", min: 65, max: null },
] as const;
export type AgeBand = (typeof AGE_BANDS)[number]["id"];

export interface PatientFilters {
  gender?: GenderFilter;
  age?: AgeBand;
}

/** The date `years` before `now`, as YYYY-MM-DD (UTC). */
function yearsBefore(now: Date, years: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

/**
 * An age band as FHIR `birthdate` search prefixes. Aged at least `min` means born on
 * or before today minus `min` years (`le`); aged at most `max` means born after today
 * minus `max + 1` years (`gt`). Both together give a range: `birthdate=le…&birthdate=gt…`.
 */
export function ageBandParams(band: AgeBand, now = new Date()): string[] {
  const def = AGE_BANDS.find((b) => b.id === band);
  if (!def) return [];
  const out: string[] = [];
  if (def.min !== null) out.push(`le${yearsBefore(now, def.min)}`);
  if (def.max !== null) out.push(`gt${yearsBefore(now, def.max + 1)}`);
  return out;
}

/**
 * First page of the patient list. Newest first, so a patient you just created or
 * edited shows up at the top. `name` is FHIR's standard string search: a
 * case-insensitive "starts with" match on any part of any name (given, family,
 * prefix...), so "joh" finds John and Johnson.
 *
 * Filters run on the server too: `gender=` and an age band as `birthdate=` prefixes.
 *
 * `_elements` asks the server for only the fields the list shows (id is always
 * returned), which halves the response. The edit form and the patient page
 * read the full record with GET Patient/{id}, so nothing is lost.
 */
export function patientSearchPath(name: string, filters: PatientFilters = {}, now = new Date()): string {
  const params = new URLSearchParams({
    _count: String(PAGE_SIZE),
    _sort: "-_lastUpdated",
    _total: "accurate",
    _elements: LIST_ELEMENTS,
  });
  const term = name.trim();
  if (term) params.set("name", term);
  if (filters.gender && filters.gender !== "all") params.set("gender", filters.gender);
  for (const value of ageBandParams(filters.age ?? "any", now)) params.append("birthdate", value);
  return `Patient?${params.toString()}`;
}

/** Fetch a page of patients: a search path, or a paging link from a previous Bundle. */
export async function searchPatients(pathOrUrl: string, signal?: AbortSignal): Promise<Bundle<Patient>> {
  const { data } = await fhirFetch<Bundle<Patient>>(pathOrUrl, { signal });
  return data;
}

export function bundlePatients(bundle: Bundle<Patient> | null | undefined): Patient[] {
  return (bundle?.entry ?? [])
    .map((entry) => entry.resource)
    .filter((resource): resource is Patient => resource?.resourceType === "Patient");
}

export function bundleLink(bundle: Bundle | null | undefined, relation: string): string | null {
  return bundle?.link?.find((link) => link.relation === relation)?.url ?? null;
}

export async function getPatient(id: string, signal?: AbortSignal) {
  const { data, etag } = await fhirFetch<Patient>(`Patient/${encodeURIComponent(id)}`, { signal });
  return { patient: data, etag: etag ?? versionEtag(data) };
}

export async function createPatient(patient: Patient): Promise<Patient> {
  const { data } = await fhirFetch<Patient>("Patient", {
    method: "POST",
    headers: { prefer: "return=representation" },
    body: JSON.stringify(patient),
  });
  return data;
}

/**
 * PUT the full resource back. `If-Match` makes the server refuse the write if
 * someone else updated the patient after we loaded it, instead of silently
 * overwriting their change.
 */
export async function updatePatient(patient: Patient, etag: string | null): Promise<Patient> {
  if (!patient.id) throw new Error("Cannot update a patient without an id.");
  const headers: Record<string, string> = { prefer: "return=representation" };
  if (etag) headers["if-match"] = etag;
  const { data } = await fhirFetch<Patient>(`Patient/${encodeURIComponent(patient.id)}`, {
    method: "PUT",
    headers,
    body: JSON.stringify(patient),
  });
  return data;
}

function versionEtag(patient: Patient): string | null {
  return patient.meta?.versionId ? `W/"${patient.meta.versionId}"` : null;
}
