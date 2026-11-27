"use client";

import { useMemo, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { GanttChart } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ConditionItem } from "@/lib/clinical/conditions";
import type { MedicationGroup } from "@/lib/clinical/medications";
import { groupVisits, type VitalReading } from "@/lib/clinical/vitals";
import { formatFhirDate } from "@/lib/patient/format";
import { EmptyNote, SectionCard, SkeletonRows } from "./section-card";

interface Segment {
  start: number;
  end: number;
  ongoing: boolean;
  detail: string;
}

/** One row per problem / drug; recurring episodes (e.g. sinusitis twice) are segments on the same row. */
interface Span {
  key: string;
  label: string;
  start: number;
  segments: Segment[];
}

function toRows(items: { key: string; label: string; segment: Segment }[]): Span[] {
  const rows = new Map<string, Span>();
  for (const item of items) {
    const key = item.label.toLowerCase();
    const row = rows.get(key) ?? { key: item.key, label: item.label, start: item.segment.start, segments: [] };
    row.segments.push(item.segment);
    row.start = Math.min(row.start, item.segment.start);
    rows.set(key, row);
  }
  return [...rows.values()].sort((a, b) => a.start - b.start);
}

const DAY = 24 * 3600 * 1000;
const ROW_LIMIT = 12;
const date = (iso: string | undefined) => (iso ? formatFhirDate(iso.slice(0, 10)) : null);

/**
 * When did each problem start and stop, and what was prescribed around it?
 * Conditions and medications on one time axis, with vitals visits as ticks.
 */
export function TimelineSection({
  conditions,
  medications,
  vitals,
}: {
  conditions: UseQueryResult<{ conditions: ConditionItem[] }>;
  medications: UseQueryResult<{ medications: MedicationGroup[] }>;
  vitals: UseQueryResult<{ readings: VitalReading[] }>;
}) {
  const [includeFindings, setIncludeFindings] = useState(false);
  const ready = conditions.data && medications.data;
  const failed = conditions.isError || medications.isError;

  return (
    <SectionCard
      id="timeline"
      title="Clinical timeline"
      icon={<GanttChart className="size-4" />}
      subtitle="Problems and medications over time; ticks mark vital-sign visits."
      actions={
        <label className="flex items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={includeFindings}
            onChange={(e) => setIncludeFindings(e.target.checked)}
            className="size-4 accent-[var(--accent)]"
          />
          Include findings &amp; situations
        </label>
      }
    >
      {failed ? (
        <EmptyNote>The timeline needs conditions and medications; see the errors above.</EmptyNote>
      ) : !ready ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">Builds once conditions and medications have loaded…</p>
          <SkeletonRows rows={6} />
        </div>
      ) : (
        <Timeline
          conditions={conditions.data.conditions}
          medications={medications.data.medications}
          readings={vitals.data?.readings}
          includeFindings={includeFindings}
        />
      )}
    </SectionCard>
  );
}

function Timeline({
  conditions,
  medications,
  readings,
  includeFindings,
}: {
  conditions: ConditionItem[];
  medications: MedicationGroup[];
  readings: VitalReading[] | undefined;
  includeFindings: boolean;
}) {
  const [now] = useState(() => Date.now());
  const [showAll, setShowAll] = useState(false);

  const { problemSpans, medSpans, visits, domain, ticks } = useMemo(() => {
    const problemSpans = toRows(
      conditions
        .filter((c) => c.onset && (includeFindings || c.type === "disorder"))
        .map((c) => {
          const start = Date.parse(c.onset!);
          return {
            key: c.id,
            label: c.name,
            segment: {
              start,
              end: c.active ? now : c.abatement ? Date.parse(c.abatement) : start,
              ongoing: c.active,
              detail: `${date(c.onset)} – ${c.active ? "ongoing" : (date(c.abatement) ?? "resolved")}`,
            },
          };
        }),
    );

    const medSpans = toRows(
      medications
        .filter((m) => m.firstOrdered)
        .map((m) => ({
          key: m.key,
          label: m.name,
          segment: {
            start: Date.parse(m.firstOrdered!),
            end: m.active ? now : Date.parse(m.lastOrdered ?? m.firstOrdered!) + 30 * DAY,
            ongoing: m.active,
            detail: `${date(m.firstOrdered)} – ${m.active ? "current" : date(m.lastOrdered)}${
              m.orders.length > 1 ? ` · ${m.orders.length} orders` : ""
            }`,
          },
        })),
    );

    const visits = readings ? groupVisits(readings).map((v) => v.time) : [];
    const starts = [...problemSpans, ...medSpans].map((s) => s.start).concat(visits);
    const min = starts.length ? Math.min(...starts) : now - 365 * DAY;
    const pad = (now - min) * 0.02;
    const domain: [number, number] = [min - pad, now + pad];

    const firstYear = new Date(domain[0]).getUTCFullYear() + 1;
    const lastYear = new Date(domain[1]).getUTCFullYear();
    const step = Math.max(1, Math.ceil((lastYear - firstYear + 1) / 8));
    const ticks: number[] = [];
    for (let y = firstYear; y <= lastYear; y += step) ticks.push(Date.UTC(y, 0, 1));

    return { problemSpans, medSpans, visits, domain, ticks };
  }, [conditions, medications, readings, includeFindings, now]);

  if (problemSpans.length === 0 && medSpans.length === 0) {
    return <EmptyNote>No dated problems or medications to show on a timeline.</EmptyNote>;
  }

  const pct = (t: number) => ((t - domain[0]) / (domain[1] - domain[0])) * 100;
  const limit = (spans: Span[]) => (showAll ? spans : spans.slice(-ROW_LIMIT));
  const hidden = Math.max(0, problemSpans.length - ROW_LIMIT) + Math.max(0, medSpans.length - ROW_LIMIT);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div>
          {/* Axis */}
          <div className="grid grid-cols-1 items-end gap-x-3 sm:grid-cols-[minmax(140px,30%)_1fr] border-b border-border pb-1">
            <span className="hidden text-xs text-muted sm:inline">Year</span>
            <div className="relative h-5">
              {ticks.map((t) => (
                <span
                  key={t}
                  className="absolute -translate-x-1/2 text-[11px] text-subtle tabular"
                  style={{ left: `${pct(t)}%` }}
                >
                  {new Date(t).getUTCFullYear()}
                </span>
              ))}
            </div>
          </div>

          {visits.length > 0 && (
            <div className="grid grid-cols-1 items-center gap-x-3 gap-y-1 border-b sm:grid-cols-[minmax(140px,30%)_1fr] border-border py-2">
              <span className="text-xs font-medium text-muted">Vital-sign visits ({visits.length})</span>
              <div className="relative h-4" aria-hidden>
                <Gridlines ticks={ticks} pct={pct} />
                {visits.map((t) => (
                  <span key={t} className="absolute top-0 h-4 w-0.5 rounded-full bg-border-strong" style={{ left: `${pct(t)}%` }} />
                ))}
              </div>
            </div>
          )}

          <Lane title="Problems" spans={limit(problemSpans)} total={problemSpans.length} color="var(--series-1)" pct={pct} ticks={ticks} />
          <Lane title="Medications" spans={limit(medSpans)} total={medSpans.length} color="var(--series-2)" pct={pct} ticks={ticks} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
        <span className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-5 rounded-sm bg-series-1" aria-hidden /> Problem
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-5 rounded-sm bg-series-2" aria-hidden /> Medication
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-5 rounded-sm bg-series-1 opacity-35" aria-hidden /> Resolved / completed
          </span>
        </span>
        {hidden > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show most recent only" : `Show all (${hidden} more)`}
          </Button>
        )}
      </div>
    </div>
  );
}

function Gridlines({ ticks, pct }: { ticks: number[]; pct: (t: number) => number }) {
  return (
    <>
      {ticks.map((t) => (
        <span key={t} className="absolute inset-y-[-8px] w-px bg-grid" style={{ left: `${pct(t)}%` }} aria-hidden />
      ))}
    </>
  );
}

function Lane({
  title,
  spans,
  total,
  color,
  pct,
  ticks,
}: {
  title: string;
  spans: Span[];
  total: number;
  color: string;
  pct: (t: number) => number;
  ticks: number[];
}) {
  if (total === 0) return null;
  return (
    <div className="border-b border-border py-2 last:border-0">
      <p className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">
        {title} <span className="font-normal normal-case tabular">({total})</span>
      </p>
      <ol>
        {spans.map((s) => (
          <li key={s.key} className="grid grid-cols-1 items-center gap-x-3 gap-y-0.5 py-1 sm:grid-cols-[minmax(140px,30%)_1fr]">
            <span className="truncate text-sm" title={s.label}>
              {s.label}
              {s.segments.length > 1 && <span className="ml-1 text-xs text-muted">×{s.segments.length}</span>}
            </span>
            <span className="relative block h-3">
              <Gridlines ticks={ticks} pct={pct} />
              {s.segments.map((seg, i) => {
                const left = pct(seg.start);
                const width = Math.max(pct(seg.end) - left, 0.6);
                return (
                  <span
                    key={i}
                    className="absolute top-0 h-3 rounded-sm"
                    style={{
                      left: `${left}%`,
                      width: `max(${width}%, 6px)`,
                      background: color,
                      opacity: seg.ongoing ? 1 : 0.35,
                      borderTopRightRadius: seg.ongoing ? 0 : undefined,
                      borderBottomRightRadius: seg.ongoing ? 0 : undefined,
                    }}
                    title={`${s.label}: ${seg.detail}`}
                  />
                );
              })}
              <span className="sr-only">{s.segments.map((seg) => seg.detail).join("; ")}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
