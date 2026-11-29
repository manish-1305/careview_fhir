import type { ConditionItem } from "./conditions";
import { displayUnit as vitalUnit, displayValue } from "./format-vitals";
import { displayUnit as labUnit, flagLab, formatLabValue, type LabTest } from "./labs";
import { MED_STATUS_LABEL, type MedicationGroup } from "./medications";
import { flagReading, groupVisits, VITAL_BY_KIND, type VitalFlag, type VitalReading } from "./vitals";

/**
 * "Before this visit": what a clinician needs in the 30 seconds before seeing the patient.
 * Built only from data the page already loaded; it states facts from the record and
 * flags against typical adult ranges, never a diagnosis or advice.
 */

export type BriefSection = "vitals" | "labs" | "conditions" | "medications";

export interface BriefItem {
  key: string;
  section: BriefSection;
  label: string;
  detail: string;
  flag?: VitalFlag;
  /** Was in range at the previous result. */
  isNew?: boolean;
  /** For ordering changes, newest first (ms). */
  when?: number;
}

export interface VisitBrief {
  /** The latest visit with vital signs (the last check-up), if any. */
  lastVisit?: string;
  /** Changes are counted after this moment: the check-up before the last one, or a year before the latest record. */
  since?: { iso: string; kind: "previous-visit" | "one-year" };
  attention: BriefItem[];
  changes: BriefItem[];
  activeProblems: string[];
  currentMedications: string[];
}

export interface BriefInput {
  birthDate?: string;
  gender?: string;
  readings?: VitalReading[];
  labs?: LabTest[];
  conditions?: ConditionItem[];
  medications?: MedicationGroup[];
}

const YEAR_MS = 365.25 * 24 * 3600 * 1000;
const SEVERITY: Record<VitalFlag["level"], number> = { critical: 0, serious: 1, warning: 2 };

/** "Sep 2025" */
export function monthYear(iso: string | undefined): string {
  if (!iso) return "date unknown";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

const time = (iso: string | undefined) => (iso ? Date.parse(iso) : NaN);

function latestActivity(input: BriefInput): number {
  const times = [
    ...(input.readings ?? []).map((r) => r.time),
    ...(input.labs ?? []).flatMap((t) => t.results.map((r) => r.time)),
    ...(input.conditions ?? []).flatMap((c) => [time(c.onset), time(c.abatement)]),
    ...(input.medications ?? []).map((m) => time(m.lastOrdered)),
  ].filter((t) => Number.isFinite(t));
  return times.length ? Math.max(...times) : NaN;
}

export function buildVisitBrief(input: BriefInput): VisitBrief {
  const patient = { birthDate: input.birthDate, gender: input.gender };
  const visits = input.readings ? groupVisits(input.readings) : [];
  const [last, previous] = visits;

  let since: VisitBrief["since"];
  if (previous) since = { iso: previous.iso, kind: "previous-visit" };
  else {
    const latest = latestActivity(input);
    if (Number.isFinite(latest)) since = { iso: new Date(latest - YEAR_MS).toISOString(), kind: "one-year" };
  }
  const cutoff = since ? Date.parse(since.iso) : -Infinity;
  const after = (iso: string | undefined) => Number.isFinite(time(iso)) && time(iso) > cutoff;

  const attention: BriefItem[] = [];
  const changes: BriefItem[] = [];

  // Vitals out of range at the last visit.
  if (last) {
    for (const reading of Object.values(last.readings)) {
      if (!reading) continue;
      const flag = flagReading(reading, input.birthDate);
      if (!flag) continue;
      const def = VITAL_BY_KIND[reading.kind];
      attention.push({
        key: `vital-${reading.kind}`,
        section: "vitals",
        label: def.label,
        detail: `${displayValue(def, reading, "metric")} ${vitalUnit(def, "metric")}`.trim(),
        flag,
      });
    }
  }

  // Lab results since the cutoff: out of range now, or back in range.
  for (const test of input.labs ?? []) {
    const latest = test.results[test.results.length - 1];
    if (!latest || latest.time <= cutoff) continue;
    const prev = test.results[test.results.length - 2];
    const flag = flagLab(test, latest, patient);
    const prevFlag = prev ? flagLab(test, prev, patient) : null;
    const unit = labUnit(latest.unit ?? test.unit);
    const value =
      latest.value !== undefined ? `${formatLabValue(latest.value, test.decimals)}${unit ? ` ${unit}` : ""}` : (latest.text ?? "");
    const was = prev?.value !== undefined ? `, was ${formatLabValue(prev.value, test.decimals)}` : "";
    if (flag) {
      attention.push({
        key: `lab-${test.code}`,
        section: "labs",
        label: test.name,
        detail: flag.label === value ? `${monthYear(latest.iso)}` : `${value}${was}`,
        flag,
        isNew: !!prev && !prevFlag,
      });
    } else if (prevFlag && latest.value !== undefined) {
      changes.push({
        key: `lab-${test.code}`,
        section: "labs",
        label: test.name,
        detail: `Back in range: ${value}${was}`,
        when: latest.time,
      });
    }
  }
  attention.sort((a, b) => SEVERITY[a.flag!.level] - SEVERITY[b.flag!.level]);

  // Problems that started or resolved since the cutoff.
  for (const c of input.conditions ?? []) {
    if (after(c.onset)) {
      changes.push({
        key: `cond-new-${c.id}`,
        section: "conditions",
        label: c.name,
        detail: `New ${monthYear(c.onset)}${c.active ? ", still active" : c.abatement ? `, resolved ${monthYear(c.abatement)}` : ""}`,
        when: time(c.onset),
      });
    } else if (!c.active && after(c.abatement)) {
      changes.push({
        key: `cond-res-${c.id}`,
        section: "conditions",
        label: c.name,
        detail: `Resolved ${monthYear(c.abatement)}`,
        when: time(c.abatement),
      });
    }
  }

  // Medications started since the cutoff, or ordered since and no longer current (a finished course).
  // Repeat orders of a drug that is still current are not a change.
  for (const m of input.medications ?? []) {
    const status = (MED_STATUS_LABEL[m.status] ?? m.status).toLowerCase();
    if (after(m.firstOrdered)) {
      changes.push({
        key: `med-new-${m.key}`,
        section: "medications",
        label: m.name,
        detail: `Started ${monthYear(m.firstOrdered)}${m.active ? ", current" : `, now ${status}`}`,
        when: time(m.firstOrdered),
      });
    } else if (!m.active && after(m.lastOrdered)) {
      changes.push({
        key: `med-end-${m.key}`,
        section: "medications",
        label: m.name,
        detail: `Ordered ${monthYear(m.lastOrdered)}, now ${status}`,
        when: time(m.lastOrdered),
      });
    }
  }
  changes.sort((a, b) => (b.when ?? 0) - (a.when ?? 0));

  return {
    lastVisit: last?.iso,
    since,
    attention,
    changes,
    activeProblems: (input.conditions ?? []).filter((c) => c.active && c.type === "disorder").map((c) => c.name),
    currentMedications: (input.medications ?? []).filter((m) => m.active).map((m) => m.name),
  };
}
