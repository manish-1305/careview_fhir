import type { HumanName, Patient } from "fhir/r4";
import { pickName } from "./format";
import { GENDERS, type PatientFormInput, type PatientFormValues } from "./schema";

/** "Mary  Jane" → ["Mary", "Jane"]: FHIR stores each given name as its own array item. */
export function splitGivenNames(value: string): string[] {
  return value.trim().split(/\s+/).filter(Boolean);
}

/** Pre-fill values for the form. Fields the form can't represent (e.g. a partial birth date) start empty. */
export function toFormValues(patient?: Patient): PatientFormInput {
  const name = pickName(patient);
  const gender = patient?.gender && (GENDERS as readonly string[]).includes(patient.gender) ? patient.gender : "";
  const birthDate = /^\d{4}-\d{2}-\d{2}$/.test(patient?.birthDate ?? "") ? patient!.birthDate! : "";
  return {
    given: name?.given?.join(" ") ?? "",
    family: name?.family ?? "",
    gender,
    birthDate,
  };
}

/**
 * Builds the FHIR R4 Patient to send.
 *
 * New patient: a minimal resource with one official name.
 * Existing patient: a copy of the latest server version with only the edited
 * fields changed. Identifiers, contact details, addresses, extensions and any
 * other names (maiden, nickname...) are kept as they were. A generated narrative
 * (`text`) is removed because it would describe the old values.
 */
export function buildPatient(values: PatientFormValues, existing?: Patient): Patient {
  const given = splitGivenNames(values.given);
  const family = values.family.trim();

  if (!existing) {
    return {
      resourceType: "Patient",
      name: [{ use: "official", given, family }],
      gender: values.gender,
      birthDate: values.birthDate,
    };
  }

  const updated: Patient = structuredClone(existing);
  const names: HumanName[] = updated.name ? [...updated.name] : [];
  const target = pickName(existing);
  const index = target ? (existing.name ?? []).indexOf(target) : -1;

  if (index >= 0) {
    // Drop `text`: it would no longer match the edited parts.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { text, ...rest } = names[index];
    names[index] = { ...rest, given, family };
  } else {
    names.unshift({ use: "official", given, family });
  }

  updated.name = names;
  updated.gender = values.gender;
  updated.birthDate = values.birthDate;

  // A generated narrative is a rendering of the old structured data (it repeats
  // the old name and birth date). Drop it rather than leave it contradicting the edit.
  if (updated.text?.status === "generated") delete updated.text;
  return updated;
}
