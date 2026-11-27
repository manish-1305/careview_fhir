import type { Condition } from "fhir/r4";

export function conditionsSearchPath(patientId: string): string {
  return `Condition?patient=${encodeURIComponent(patientId)}&_count=500`;
}

/** SNOMED CT semantic tags that appear in display text, e.g. "Hyperlipidemia (disorder)". */
const SEMANTIC_TAGS = new Set([
  "disorder",
  "finding",
  "situation",
  "morphologic abnormality",
  "procedure",
  "person",
  "event",
  "observable entity",
  "clinical finding",
]);

export type ConditionType = "disorder" | "finding" | "situation" | "other";

export interface ConditionItem {
  id: string;
  name: string;
  type: ConditionType;
  code?: string;
  clinicalStatus: string;
  active: boolean;
  onset?: string;
  abatement?: string;
}

/** "Hyperlipidemia (disorder)" → { name: "Hyperlipidemia", tag: "disorder" }. Other parentheses are kept. */
export function splitSemanticTag(text: string): { name: string; tag?: string } {
  const m = /^(.*\S)\s*\(([^()]+)\)\s*$/.exec(text.trim());
  if (m && SEMANTIC_TAGS.has(m[2].toLowerCase())) return { name: m[1], tag: m[2].toLowerCase() };
  return { name: text.trim() };
}

function typeOf(tag: string | undefined): ConditionType {
  if (tag === "disorder" || tag === "morphologic abnormality") return "disorder";
  if (tag === "finding" || tag === "clinical finding" || tag === "observable entity") return "finding";
  if (tag === "situation" || tag === "event") return "situation";
  return "other";
}

const ACTIVE_STATUSES = new Set(["active", "recurrence", "relapse"]);

export function parseConditions(conditions: Condition[]): ConditionItem[] {
  return conditions
    .filter((c) => c.verificationStatus?.coding?.[0]?.code !== "entered-in-error")
    .map((c) => {
      const coding = c.code?.coding?.find((x) => x.display) ?? c.code?.coding?.[0];
      const raw = c.code?.text ?? coding?.display ?? "Unnamed condition";
      const { name, tag } = splitSemanticTag(raw);
      const status = c.clinicalStatus?.coding?.[0]?.code ?? "unknown";
      return {
        id: c.id ?? raw,
        name,
        type: typeOf(tag),
        code: coding?.code,
        clinicalStatus: status,
        active: ACTIVE_STATUSES.has(status),
        onset: c.onsetDateTime ?? c.onsetPeriod?.start ?? c.recordedDate,
        abatement: c.abatementDateTime ?? c.abatementPeriod?.end,
      };
    })
    .sort((a, b) => (b.onset ?? "").localeCompare(a.onset ?? ""));
}
