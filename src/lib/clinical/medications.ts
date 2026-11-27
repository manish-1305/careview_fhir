import type { Dosage, Medication, MedicationRequest } from "fhir/r4";

/**
 * `_include` brings the Medication resources that some requests point to
 * (medicationReference) in the same response; without it those rows have no name.
 */
export function medicationsSearchPath(patientId: string): string {
  return `MedicationRequest?patient=${encodeURIComponent(patientId)}&_include=MedicationRequest:medication&_count=500`;
}

export interface MedicationOrder {
  id: string;
  status: string;
  authoredOn?: string;
  frequency?: string;
  reason?: string;
}

export interface MedicationGroup {
  key: string;
  name: string;
  /** Rolled-up status: active if any order is active, otherwise the latest order's status. */
  status: string;
  active: boolean;
  firstOrdered?: string;
  lastOrdered?: string;
  frequency?: string;
  reasons: string[];
  /** Newest first. */
  orders: MedicationOrder[];
}

const RXNORM = "http://www.nlm.nih.gov/research/umls/rxnorm";

function codeableName(cc: Medication["code"]): { name?: string; code?: string } {
  const coding = cc?.coding?.find((c) => c.system === RXNORM) ?? cc?.coding?.[0];
  return { name: cc?.text ?? coding?.display, code: coding?.code };
}

const PERIOD_UNIT: Record<string, [string, string]> = {
  s: ["second", "seconds"],
  min: ["minute", "minutes"],
  h: ["hour", "hours"],
  d: ["day", "days"],
  wk: ["week", "weeks"],
  mo: ["month", "months"],
  a: ["year", "years"],
};

/** "1× per day", "2× per day", "every 6 hours", "as needed". */
export function describeDosage(dosage: Dosage | undefined): string | undefined {
  if (!dosage) return undefined;
  if (dosage.text) return dosage.text;
  const repeat = dosage.timing?.repeat;
  const parts: string[] = [];
  if (repeat?.period && repeat.periodUnit) {
    const [one, many] = PERIOD_UNIT[repeat.periodUnit] ?? [repeat.periodUnit, repeat.periodUnit];
    const frequency = repeat.frequency ?? 1;
    if (frequency === 1 && repeat.period !== 1) parts.push(`every ${repeat.period} ${many}`);
    else parts.push(`${frequency}× per ${repeat.period === 1 ? one : `${repeat.period} ${many}`}`);
  }
  if (dosage.asNeededBoolean) parts.push("as needed");
  return parts.length ? parts.join(", ") : undefined;
}

export function parseMedications(requests: MedicationRequest[], medications: Medication[]): MedicationGroup[] {
  const medsById = new Map<string, Medication>();
  for (const m of medications) if (m.id) medsById.set(`Medication/${m.id}`, m);

  const groups = new Map<string, MedicationGroup>();
  for (const r of requests) {
    if (r.status === "entered-in-error") continue;

    let { name, code } = codeableName(r.medicationCodeableConcept);
    if (!name && r.medicationReference) {
      const ref = r.medicationReference.reference ?? "";
      const med = medsById.get(ref) ?? medsById.get(`Medication/${ref.split("/").pop()}`);
      ({ name, code } = codeableName(med?.code));
      name ??= r.medicationReference.display;
    }
    name ??= "Unnamed medication";
    const key = code ? `rx:${code}` : `name:${name.toLowerCase()}`;

    const reason =
      r.reasonReference?.map((x) => x.display).find(Boolean) ??
      r.reasonCode?.map((x) => x.text ?? x.coding?.[0]?.display).find(Boolean);

    const order: MedicationOrder = {
      id: r.id ?? `${key}-${r.authoredOn}`,
      status: r.status ?? "unknown",
      authoredOn: r.authoredOn,
      frequency: describeDosage(r.dosageInstruction?.[0]),
      reason: reason?.replace(/\s*\((disorder|finding|situation)\)\s*$/i, ""),
    };

    const group =
      groups.get(key) ??
      ({ key, name, status: "", active: false, reasons: [], orders: [] } satisfies MedicationGroup as MedicationGroup);
    group.orders.push(order);
    groups.set(key, group);
  }

  for (const g of groups.values()) {
    g.orders.sort((a, b) => (b.authoredOn ?? "").localeCompare(a.authoredOn ?? ""));
    g.active = g.orders.some((o) => o.status === "active");
    g.status = g.active ? "active" : (g.orders.find((o) => o.status === "on-hold")?.status ?? g.orders[0].status);
    const dated = g.orders.filter((o) => o.authoredOn);
    g.lastOrdered = dated[0]?.authoredOn;
    g.firstOrdered = dated[dated.length - 1]?.authoredOn;
    g.frequency = (g.orders.find((o) => o.status === "active") ?? g.orders[0]).frequency;
    g.reasons = [...new Set(g.orders.map((o) => o.reason).filter((x): x is string => !!x))];
  }

  return [...groups.values()].sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    return (b.lastOrdered ?? "").localeCompare(a.lastOrdered ?? "");
  });
}

export const MED_STATUS_LABEL: Record<string, string> = {
  active: "Active",
  "on-hold": "On hold",
  completed: "Completed",
  stopped: "Stopped",
  cancelled: "Cancelled",
  draft: "Draft",
  unknown: "Unknown",
};
