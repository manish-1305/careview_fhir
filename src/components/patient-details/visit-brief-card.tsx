"use client";

import { useMemo } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { ClipboardList, Loader2 } from "lucide-react";
import type { ConditionItem } from "@/lib/clinical/conditions";
import type { LabTest } from "@/lib/clinical/labs";
import type { MedicationGroup } from "@/lib/clinical/medications";
import type { VitalReading } from "@/lib/clinical/vitals";
import { buildVisitBrief, type BriefItem } from "@/lib/clinical/visit-brief";
import { formatFhirDate } from "@/lib/patient/format";
import { FlagChip } from "./flag-chip";

interface VisitBriefCardProps {
  birthDate?: string;
  gender?: string;
  vitals: UseQueryResult<{ readings: VitalReading[] }>;
  labs: UseQueryResult<{ tests: LabTest[] }>;
  conditions: UseQueryResult<{ conditions: ConditionItem[] }>;
  medications: UseQueryResult<{ medications: MedicationGroup[] }>;
}

const dateOf = (iso: string | undefined) => (iso ? formatFhirDate(iso.slice(0, 10)) : null);

/**
 * "Before this visit": the page's answer to "what needs my attention for this patient today?".
 * It fills in as each section's data arrives and links every line to its evidence below.
 */
export function VisitBriefCard({ birthDate, gender, vitals, labs, conditions, medications }: VisitBriefCardProps) {
  const brief = useMemo(
    () =>
      buildVisitBrief({
        birthDate,
        gender,
        readings: vitals.data?.readings,
        labs: labs.data?.tests,
        conditions: conditions.data?.conditions,
        medications: medications.data?.medications,
      }),
    [birthDate, gender, vitals.data, labs.data, conditions.data, medications.data],
  );

  const queries = [vitals, labs, conditions, medications];
  const loading = queries.some((q) => q.isPending);
  const failed = queries.some((q) => q.isError);
  const sinceText =
    brief.since?.kind === "previous-visit"
      ? `the check-up before, ${dateOf(brief.since.iso)}`
      : brief.since
        ? `${dateOf(brief.since.iso)} (one year before the latest record)`
        : null;

  return (
    <section
      id="brief"
      aria-labelledby="brief-title"
      className="scroll-mt-32 rounded-2xl border border-accent/40 bg-surface shadow-card"
    >
      <header className="flex flex-col gap-1 border-b border-border px-4 py-4 sm:px-5">
        <h2 id="brief-title" className="flex items-center gap-2 text-base font-semibold tracking-tight">
          <span className="text-accent-text" aria-hidden>
            <ClipboardList className="size-4" />
          </span>
          Before this visit
          {loading && <Loader2 className="size-3.5 animate-spin text-subtle" aria-label="Still loading" />}
        </h2>
        <p className="text-xs text-muted">
          {brief.lastVisit ? <>Last check-up {dateOf(brief.lastVisit)}. </> : vitals.data ? <>No check-up with vital signs on record. </> : null}
          {sinceText && <>Changes are counted since {sinceText}.</>}
        </p>
      </header>

      <div className="grid gap-5 p-4 sm:p-5 md:grid-cols-3">
        <Column
          title="Needs attention"
          loading={vitals.isPending || labs.isPending}
          items={brief.attention}
          empty="Nothing out of range at the last check-up or in recent lab results."
        />
        <Column
          title="Changed since then"
          loading={labs.isPending || conditions.isPending || medications.isPending}
          items={brief.changes}
          empty="No new problems, medication courses or lab changes in this period."
        />
        <div className="flex flex-col gap-3">
          <ColumnTitle>Ongoing</ColumnTitle>
          <Ongoing
            label="Active problems"
            href="#conditions"
            loading={conditions.isPending}
            names={brief.activeProblems}
            none="None recorded"
          />
          <Ongoing
            label="Current medications"
            href="#medications"
            loading={medications.isPending}
            names={brief.currentMedications}
            none="None"
          />
        </div>
      </div>

      <p className="border-t border-border px-4 py-2.5 text-xs text-subtle sm:px-5">
        {failed && <span className="font-medium text-danger">Some sections did not load, so this summary may be incomplete. </span>}
        Facts from the record, flagged against typical adult ranges. Not a diagnosis or advice. Each line links to the
        details below.
      </p>
    </section>
  );
}

function ColumnTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{children}</h3>;
}

function Column({ title, loading, items, empty }: { title: string; loading: boolean; items: BriefItem[]; empty: string }) {
  return (
    <div className="flex flex-col gap-3">
      <ColumnTitle>
        {title}
        {!loading && items.length > 0 && <span className="ml-1.5 font-normal tracking-normal tabular">{items.length}</span>}
      </ColumnTitle>
      {items.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {items.map((item) => (
            <li key={item.key}>
              <a
                href={`#${item.section}`}
                className="-mx-2 flex flex-col gap-0.5 rounded-lg px-2 py-1.5 hover:bg-surface-2"
              >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                  {item.label}
                  {item.flag && <FlagChip flag={item.flag} size="xs" />}
                  {item.isNew && (
                    <span className="rounded-full border border-border-strong px-1.5 text-[11px] font-medium text-muted">
                      New
                    </span>
                  )}
                </span>
                <span className="text-xs text-muted tabular">{item.detail}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : loading ? (
        <div className="flex flex-col gap-2" aria-hidden>
          <div className="skeleton h-8" />
          <div className="skeleton h-8" />
        </div>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
      {loading && items.length > 0 && <p className="text-xs text-subtle">More may appear as sections load…</p>}
    </div>
  );
}

function Ongoing({
  label,
  href,
  loading,
  names,
  none,
}: {
  label: string;
  href: string;
  loading: boolean;
  names: string[];
  none: string;
}) {
  return (
    <a href={href} className="-mx-2 flex flex-col gap-0.5 rounded-lg px-2 py-1.5 hover:bg-surface-2">
      <span className="text-xs text-muted">{label}</span>
      {loading ? (
        <span className="skeleton mt-1 h-4 w-40" aria-hidden />
      ) : (
        <span className="text-sm font-medium">{names.length ? names.join(", ") : none}</span>
      )}
    </a>
  );
}
