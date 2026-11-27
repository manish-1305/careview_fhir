"use client";

import { Fragment, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { ChevronRight, Pill } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { MED_STATUS_LABEL, type MedicationGroup } from "@/lib/clinical/medications";
import { formatFhirDate } from "@/lib/patient/format";
import { EmptyNote, Freshness, QueryContent, SectionCard, SkeletonRows } from "./section-card";

interface MedicationsData {
  medications: MedicationGroup[];
  fetchedAt: number;
}

type StatusFilter = "active" | "all";

export function MedicationsSection({ query }: { query: UseQueryResult<MedicationsData> }) {
  const [chosen, setStatus] = useState<StatusFilter | null>(null);
  const all = query.data?.medications ?? [];
  const activeCount = all.filter((m) => m.active).length;
  // Default to "Current", unless nothing is current: then show the history rather than an empty table.
  const status: StatusFilter = chosen ?? (query.data && activeCount === 0 ? "all" : "active");

  return (
    <SectionCard
      id="medications"
      title="Medications"
      icon={<Pill className="size-4" />}
      count={query.data ? activeCount : undefined}
      subtitle={query.data && (
        <>
          {activeCount} current · {all.length} on record · <Freshness fetchedAt={query.data.fetchedAt} />
        </>
      )}
      actions={
        <Segmented<StatusFilter>
          label="Medication status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "active", label: `Current${query.data ? ` ${activeCount}` : ""}` },
            { value: "all", label: `All${query.data ? ` ${all.length}` : ""}` },
          ]}
        />
      }
    >
      <QueryContent query={query} label="medications" skeleton={<SkeletonRows rows={4} />}>
        {(data) => <MedicationsBody medications={data.medications} status={status} />}
      </QueryContent>
    </SectionCard>
  );
}

function MedicationsBody({ medications, status }: { medications: MedicationGroup[]; status: StatusFilter }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const shown = status === "active" ? medications.filter((m) => m.active) : medications;

  if (medications.length === 0) return <EmptyNote>No medications are recorded for this patient.</EmptyNote>;
  if (shown.length === 0) {
    return <EmptyNote>No current medications. Switch to “All” to see {medications.length} past medications.</EmptyNote>;
  }

  return (
    <div className="max-h-[520px] overflow-auto rounded-xl border border-border">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">Medications grouped by drug, current first</caption>
        <thead>
          <tr className="text-left text-xs text-muted">
            <th scope="col" className="sticky top-0 border-b border-border bg-surface-2 px-3 py-2.5 font-medium">
              Medication
            </th>
            <th scope="col" className="sticky top-0 border-b border-border bg-surface-2 px-3 py-2.5 font-medium">
              Status
            </th>
            <th
              scope="col"
              className="sticky top-0 hidden border-b border-border bg-surface-2 px-3 py-2.5 font-medium md:table-cell xl:hidden 2xl:table-cell"
            >
              Prescribed
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((m) => {
            const expanded = open.has(m.key);
            const toggle = () => {
              const next = new Set(open);
              if (expanded) next.delete(m.key);
              else next.add(m.key);
              setOpen(next);
            };
            return (
              <Fragment key={m.key}>
                <tr className="align-top hover:bg-surface-2">
                  <td className="border-b border-border px-3 py-2.5">
                    <div className="flex items-start gap-1.5">
                      {m.orders.length > 1 ? (
                        <button
                          type="button"
                          onClick={toggle}
                          aria-expanded={expanded}
                          aria-label={`${expanded ? "Hide" : "Show"} ${m.orders.length} orders for ${m.name}`}
                          className="no-print -ml-1 rounded p-0.5 text-muted hover:bg-surface-2 hover:text-text"
                        >
                          <ChevronRight className={`size-4 transition-transform ${expanded ? "rotate-90" : ""}`} aria-hidden />
                        </button>
                      ) : (
                        <span className="w-4 shrink-0" aria-hidden />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium">{m.name}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          {[m.frequency, m.reasons.length ? `for ${m.reasons.join(", ")}` : null].filter(Boolean).join(" · ") ||
                            "No dosage or reason recorded"}
                        </p>
                        {/* Shown under the name wherever the Prescribed column is hidden (narrow, or side-by-side at xl). */}
                        <p className="mt-0.5 text-xs text-muted md:hidden xl:block 2xl:hidden">{prescribedText(m)}</p>
                      </div>
                    </div>
                  </td>
                  <td className="border-b border-border px-3 py-2.5">
                    <MedStatus status={m.status} />
                  </td>
                  <td className="hidden border-b border-border px-3 py-2.5 text-xs whitespace-nowrap text-muted md:table-cell xl:hidden 2xl:table-cell">
                    {prescribedText(m)}
                  </td>
                </tr>
                {expanded && (
                  <tr>
                    <td colSpan={3} className="border-b border-border bg-surface-2 px-3 py-2 pl-10">
                      <ol className="flex flex-col gap-1 text-xs" aria-label={`Order history for ${m.name}`}>
                        {m.orders.map((o) => (
                          <li key={o.id} className="flex flex-wrap gap-x-3">
                            <span className="w-24 tabular">{o.authoredOn ? formatFhirDate(o.authoredOn.slice(0, 10)) : "Undated"}</span>
                            <span className="w-20 text-muted">{MED_STATUS_LABEL[o.status] ?? o.status}</span>
                            {o.frequency && <span className="text-muted">{o.frequency}</span>}
                          </li>
                        ))}
                      </ol>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function prescribedText(m: MedicationGroup): string {
  const last = m.lastOrdered ? formatFhirDate(m.lastOrdered.slice(0, 10)) : null;
  const firstYear = m.firstOrdered?.slice(0, 4);
  if (!last) return "Date not recorded";
  if (m.orders.length === 1) return last;
  return `Last ${last} · since ${firstYear} · ${m.orders.length} orders`;
}

function MedStatus({ status }: { status: string }) {
  const label = MED_STATUS_LABEL[status] ?? status;
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-text">
        <span className="size-1.5 rounded-full bg-accent" aria-hidden />
        {label}
      </span>
    );
  }
  return <span className="text-xs text-muted">{label}</span>;
}
