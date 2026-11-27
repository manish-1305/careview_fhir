import type { Patient } from "fhir/r4";
import { describe, expect, it } from "vitest";
import {
  displayGender,
  displayName,
  formatAge,
  formatAgeLong,
  formatFhirDate,
  initials,
  medicalRecordNumber,
  todayIso,
} from "./format";
import { buildPatient, toFormValues } from "./mapper";
import { isRealDate, patientFormSchema } from "./schema";

const synthea: Patient = {
  resourceType: "Patient",
  id: "abc",
  meta: { versionId: "3" },
  identifier: [{ system: "urn:mrn", value: "123" }],
  telecom: [{ system: "phone", value: "555-0100" }],
  name: [
    { use: "maiden", family: "Wiza", given: ["Livia", "Argentina"], prefix: ["Mrs."] },
    { use: "official", family: "Cartwright", given: ["Livia", "Argentina"], prefix: ["Mrs."], text: "Mrs. Livia Argentina Cartwright" },
  ],
  gender: "female",
  birthDate: "1958-06-04",
};

describe("display helpers", () => {
  it("prefers the official name over maiden", () => {
    expect(displayName(synthea)).toBe("Livia Argentina Cartwright");
    expect(initials(synthea)).toBe("LC");
  });
  it("falls back to name.text, then a placeholder", () => {
    expect(displayName({ resourceType: "Patient", name: [{ text: "Baby Doe" }] })).toBe("Baby Doe");
    expect(displayName({ resourceType: "Patient" })).toBe("Unnamed patient");
    expect(initials({ resourceType: "Patient" })).toBe("?");
  });
  it("handles a family-only name", () => {
    expect(displayName({ resourceType: "Patient", name: [{ family: "Smith" }] })).toBe("Smith");
  });
  it("labels gender", () => {
    expect(displayGender("unknown")).toBe("Unknown");
    expect(displayGender(undefined)).toBe("Not recorded");
  });
  it("formats full and partial FHIR dates", () => {
    expect(formatFhirDate("1958-06-04")).toBe("4 Jun 1958");
    expect(formatFhirDate("1980-05")).toBe("May 1980");
    expect(formatFhirDate("1980")).toBe("1980");
    expect(formatFhirDate("garbage")).toBeNull();
    expect(formatFhirDate(undefined)).toBeNull();
  });
  it("computes age in years, months or days", () => {
    const now = new Date(2026, 10, 24); // 24 Nov 2026, local time
    expect(formatAge("1958-06-04", now)).toBe("68 y");
    expect(formatAge("1958-11-25", now)).toBe("67 y"); // birthday tomorrow
    expect(formatAge("2026-01-10", now)).toBe("10 mo");
    expect(formatAge("2026-11-20", now)).toBe("4 d");
    expect(formatAge("2027-01-01", now)).toBeNull();
    expect(formatAge("1980", now)).toBeNull();
    expect(formatAgeLong("1958-06-04", now)).toBe("68 years");
    expect(formatAgeLong("2025-11-01", now)).toBe("12 months");
    expect(formatAgeLong("2026-10-24", now)).toBe("1 month");
    expect(formatAgeLong("2026-11-23", now)).toBe("1 day");
  });
});

describe("form validation", () => {
  const valid = { given: "  Mary   Jane ", family: "O'Brien-Smith", gender: "female", birthDate: "1990-02-28" };

  it("accepts valid input and normalises whitespace", () => {
    const result = patientFormSchema.safeParse(valid);
    expect(result.success).toBe(true);
    expect(result.data?.given).toBe("Mary Jane");
  });
  it("accepts accented names", () => {
    expect(patientFormSchema.safeParse({ ...valid, given: "José Luis", family: "Núñez" }).success).toBe(true);
  });
  it.each([
    ["given", "", "Given name is required"],
    ["given", "   ", "Given name is required"],
    ["family", "Smith2", "Family name can only contain"],
    ["family", "a".repeat(51), "50 characters or fewer"],
    ["gender", "", "Select a gender"],
    ["gender", "M", "Select a gender"],
    ["birthDate", "", "Date of birth is required"],
    ["birthDate", "01/02/1990", "YYYY-MM-DD"],
    ["birthDate", "2023-02-30", "real calendar date"],
    ["birthDate", "1899-12-31", "on or after 1 Jan 1900"],
  ])("rejects %s = %j", (field, value, message) => {
    const result = patientFormSchema.safeParse({ ...valid, [field]: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.message).join(" | ")).toContain(message);
  });
  it("rejects a birth date in the future", () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const result = patientFormSchema.safeParse({ ...valid, birthDate: todayIso(tomorrow) });
    expect(result.error?.issues[0].message).toBe("Date of birth cannot be in the future");
  });
  it("accepts today as a birth date", () => {
    expect(patientFormSchema.safeParse({ ...valid, birthDate: todayIso() }).success).toBe(true);
  });
  it("checks real calendar dates including leap years", () => {
    expect(isRealDate("2024-02-29")).toBe(true);
    expect(isRealDate("2023-02-29")).toBe(false);
    expect(isRealDate("2023-13-01")).toBe(false);
  });
});

describe("FHIR mapping", () => {
  it("builds a minimal R4 Patient for create", () => {
    expect(buildPatient({ given: "Asha Maria", family: "Rao", gender: "female", birthDate: "1987-04-12" })).toEqual({
      resourceType: "Patient",
      name: [{ use: "official", given: ["Asha", "Maria"], family: "Rao" }],
      gender: "female",
      birthDate: "1987-04-12",
    });
  });

  it("pre-fills the form from the official name", () => {
    expect(toFormValues(synthea)).toEqual({ given: "Livia Argentina", family: "Cartwright", gender: "female", birthDate: "1958-06-04" });
  });

  it("leaves unrepresentable values empty", () => {
    expect(toFormValues({ resourceType: "Patient", birthDate: "1980" })).toEqual({ given: "", family: "", gender: "", birthDate: "" });
  });

  it("edits only the official name and keeps everything else", () => {
    const updated = buildPatient({ given: "Livia", family: "Smith", gender: "other", birthDate: "1958-06-05" }, synthea);
    expect(updated.id).toBe("abc");
    expect(updated.identifier).toEqual(synthea.identifier);
    expect(updated.telecom).toEqual(synthea.telecom);
    expect(updated.name?.[0]).toEqual(synthea.name?.[0]); // maiden untouched
    expect(updated.name?.[1]).toEqual({ use: "official", family: "Smith", given: ["Livia"], prefix: ["Mrs."] });
    expect(updated.gender).toBe("other");
    expect(updated.birthDate).toBe("1958-06-05");
    expect(synthea.name?.[1].family).toBe("Cartwright"); // input not mutated
  });

  it("drops a generated narrative but keeps an authored one", () => {
    const generated = buildPatient(
      { given: "A", family: "B", gender: "male", birthDate: "2000-01-01" },
      { ...synthea, text: { status: "generated", div: "<div>Old name</div>" } },
    );
    expect(generated.text).toBeUndefined();
    const authored = buildPatient(
      { given: "A", family: "B", gender: "male", birthDate: "2000-01-01" },
      { ...synthea, text: { status: "additional", div: "<div>Note</div>" } },
    );
    expect(authored.text?.status).toBe("additional");
  });

  it("finds the medical record number", () => {
    expect(medicalRecordNumber(synthea)).toBeNull();
    expect(
      medicalRecordNumber({
        resourceType: "Patient",
        identifier: [{ value: "x" }, { type: { coding: [{ code: "MR" }] }, value: "MRN-42" }],
      }),
    ).toBe("MRN-42");
  });

  it("adds an official name to a patient that had none", () => {
    const updated = buildPatient({ given: "A", family: "B", gender: "male", birthDate: "2000-01-01" }, { resourceType: "Patient", id: "x" });
    expect(updated.name).toEqual([{ use: "official", given: ["A"], family: "B" }]);
  });
});
