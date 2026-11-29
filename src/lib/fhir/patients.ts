import type { Bundle, Patient } from "fhir/r4";
import { fhirFetch } from "./client";

export const PAGE_SIZE = 20;

/** Fields the patient list displays: name, gender, date of birth, MRN. */
const LIST_ELEMENTS = "name,gender,birthDate,identifier";

/**
 * First page of the patient list. Newest first, so a patient you just created or
 * edited shows up at the top. `name` is FHIR's standard string search: a
 * case-insensitive "starts with" match on any part of any name (given, family,
 * prefix...), so "joh" finds John and Johnson.
 *
 * `_elements` asks the server for only the fields the list shows (id is always
 * returned), which halves the response. The edit form and the patient page
 * read the full record with GET Patient/{id}, so nothing is lost.
 */
export function patientSearchPath(name: string, count = PAGE_SIZE): string {
  const params = new URLSearchParams({
    _count: String(count),
    _sort: "-_lastUpdated",
    _total: "accurate",
    _elements: LIST_ELEMENTS,
  });
  const term = name.trim();
  if (term) params.set("name", term);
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
