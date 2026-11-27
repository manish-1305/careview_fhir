"use client";

import { useMemo, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Stethoscope } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import type { ConditionItem, ConditionType } from "@/lib/clinical/conditions";
import { formatFhirDate } from "@/lib/patient/format";
import { EmptyNote, Freshness, QueryContent, SectionCard, SkeletonRows } from "./section-card";

interface ConditionsData {
  conditions: ConditionItem[];
  fetchedAt: number;
}

type StatusFilter = "active" | "all";

const TYPE_LABEL: Record<ConditionType, string> = {
  disorder: "Disorder",
  finding: "Finding",
  situation: "Situation",
  other: "Other",
};
const TYPE_ORDER: ConditionType[] = ["disorder", "finding", "situation", "other"];

export function ConditionsSection({ query }: { query: UseQueryResult<ConditionsData> }) {
  const [chosen, setStatus] = useState<StatusFilter | null>(null);
  const [types, setTypes] = useState<Set<ConditionType>>(() => new Set(TYPE_ORDER));
  const all = query.data?.conditions ?? [];
  const activeCount = all.filter((c) => c.active).length;
  // Default to "Active", unless nothing is active: then show the history rather than an empty table.
  const status: StatusFilter = chosen ?? (query.data && activeCount === 0 ? "all" : "active");

  return (
    <SectionCard
      id="conditions"
      title="Conditions"
      icon={<Stethoscope className="size-4" />}
      count={query.data ? activeCount : undefined}
      subtitle={query.data && (
        <>
          {activeCount} active · {all.length} on record · <Freshness fetchedAt={query.data.fetchedAt} />
        </>
      )}
      actions={
        <Segmented<StatusFilter>
          label="Condition status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "active", label: `Active${query.data ? ` ${activeCount}` : ""}` },
            { value: "all", label: `All${query.data ? ` ${all.length}` : ""}` },
          ]}
        />
      }
    >
      <QueryContent query={query} label="conditions" skeleton={<SkeletonRows />}>
        {(data) => <ConditionsBody conditions={data.conditions} status={status} types={types} setTypes={setTypes} />}
      </QueryContent>
    </SectionCard>
  );
}

function ConditionsBody({
  conditions,
  status,
  types,
  setTypes,
}: {
  conditions: ConditionItem[];
  status: StatusFilter;
  types: Set<ConditionType>;
  setTypes: (t: Set<ConditionType>) => void;
}) {
  const byStatus = useMemo(
    () => (status === "active" ? conditions.filter((c) => c.active) : conditions),
    [conditions, status],
  );
  const present = TYPE_ORDER.filter((t) => byStatus.some((c) => c.type === t));
  const shown = byStatus.filter((c) => types.has(c.type));

  if (conditions.length === 0) return <EmptyNote>No conditions are recorded for this patient.</EmptyNote>;

  return (
    <div className="flex flex-col gap-3">
      {present.length > 1 && (
        <div className="no-print flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by type">
          <span className="mr-1 text-xs text-muted">Show</span>
          {present.map((t) => {
            const on = types.has(t);
            const count = byStatus.filter((c) => c.type === t).length;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  const next = new Set(types);
                  if (on) next.delete(t);
                  else next.add(t);
                  setTypes(next);
                }}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  on ? "border-accent bg-accent-soft text-accent-text" : "border-border-strong text-muted hover:text-text"
                }`}
              >
                {TYPE_LABEL[t]}s <span className="tabular opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyNote>{status === "active" ? "No active conditions match these filters." : "No conditions match these filters."}</EmptyNote>
      ) : (
        <div className="max-h-[520px] overflow-auto rounded-xl border border-border">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <caption className="sr-only">Conditions, newest onset first</caption>
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="sticky top-0 border-b border-border bg-surface-2 px-3 py-2.5 font-medium">
                  Condition
                </th>
                <th scope="col" className="sticky top-0 border-b border-border bg-surface-2 px-3 py-2.5 font-medium whitespace-nowrap">
                  Onset
                </th>
                <th scope="col" className="sticky top-0 hidden border-b border-border bg-surface-2 px-3 py-2.5 font-medium sm:table-cell">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id} className="align-top hover:bg-surface-2">
                  <td className="border-b border-border px-3 py-2.5">
                    <span className="font-medium">{c.name}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      {TYPE_LABEL[c.type]}
                      <span className="sm:hidden">· {statusText(c)}</span>
                    </span>
                  </td>
                  <td className="border-b border-border px-3 py-2.5 whitespace-nowrap">
                    {c.onset ? (
                      <>
                        <time dateTime={c.onset}>{formatFhirDate(c.onset.slice(0, 10))}</time>
                        <span className="block text-xs text-muted">{since(c.onset)}</span>
                      </>
                    ) : (
                      <span className="text-subtle">Unknown</span>
                    )}
                  </td>
                  <td className="hidden border-b border-border px-3 py-2.5 sm:table-cell">
                    <StatusBadge condition={c} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function statusText(c: ConditionItem): string {
  if (c.active) return "Active";
  if (c.abatement) return `Resolved ${formatFhirDate(c.abatement.slice(0, 10))}`;
  return c.clinicalStatus.charAt(0).toUpperCase() + c.clinicalStatus.slice(1);
}

function StatusBadge({ condition }: { condition: ConditionItem }) {
  if (condition.active) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent-text">
        <span className="size-1.5 rounded-full bg-accent" aria-hidden />
        Active
      </span>
    );
  }
  return <span className="text-xs whitespace-nowrap text-muted">{statusText(condition)}</span>;
}

/** "9 y ago", "3 mo ago" */
export function since(iso: string, now = Date.now()): string {
  const months = Math.floor((now - Date.parse(iso)) / (30.44 * 24 * 3600 * 1000));
  if (months >= 24) return `${Math.floor(months / 12)} y ago`;
  if (months >= 1) return `${months} mo ago`;
  return "this month";
}
