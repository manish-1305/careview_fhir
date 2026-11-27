import { z } from "zod";
import { todayIso } from "./format";

export const GENDERS = ["male", "female", "other", "unknown"] as const;
export type Gender = (typeof GENDERS)[number];

export const MIN_BIRTH_DATE = "1900-01-01";
const NAME_MAX = 50;

/**
 * Letters (any script, including accents), with single spaces, hyphens,
 * apostrophes and periods between them: "Mary-Jane", "O'Brien", "José Luis", "St. John".
 */
const NAME_PATTERN = /^[\p{L}\p{M}]+(?:[ '’.\-]+[\p{L}\p{M}]+)*\.?$/u;

function nameField(label: string) {
  return z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(1, `${label} is required`)
        .max(NAME_MAX, `${label} must be ${NAME_MAX} characters or fewer`)
        .regex(NAME_PATTERN, `${label} can only contain letters, spaces, hyphens, apostrophes and periods`),
    );
}

/** True for a real calendar date in YYYY-MM-DD (rejects 2023-02-30). */
export function isRealDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [y, m, d] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export const patientFormSchema = z.object({
  given: nameField("Given name"),
  family: nameField("Family name"),
  gender: z
    .string()
    .refine((value): value is Gender => (GENDERS as readonly string[]).includes(value), "Select a gender")
    .transform((value) => value as Gender),
  birthDate: z
    .string()
    .min(1, "Date of birth is required")
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date as YYYY-MM-DD")
    .refine(isRealDate, "Enter a real calendar date")
    .refine((value) => value <= todayIso(), "Date of birth cannot be in the future")
    .refine((value) => value >= MIN_BIRTH_DATE, "Date of birth must be on or after 1 Jan 1900"),
});

/** What the form holds while editing (gender may still be empty). */
export type PatientFormInput = z.input<typeof patientFormSchema>;
/** What a successful validation produces. */
export type PatientFormValues = z.output<typeof patientFormSchema>;
