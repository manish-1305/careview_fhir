"use client";

import { Fragment, useMemo, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { ChevronRight, FlaskConical } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import {
  displayUnit,
  flagLab,
  formatLabValue,
  formatRange,
  LAB_PANELS,
  referenceRange,
  type LabFlag,
  type LabResult,
  type LabTest,
} from "@/lib/clinical/labs";
import { ageAt } from "@/lib/clinical/vitals";
import { formatFhirDate } from "@/lib/patient/format";
import { FlagChip } from "./flag-chip";
import { EmptyNote, Freshness, QueryContent, SectionCard, SkeletonRows } from "./section-card";

interface LabsData {
  tests: LabTest[];
  fetchedAt: number;
}

interface PatientInfo {
  birthDate?: string;
  gender?: string;
}

type Filter = "all" | "flagged";

interface Row {
  test: LabTest;
  latest: LabResult;
  previous?: LabResult;
  flag: LabFlag | null;
  range?: [number | null, number | null];
}

function buildRows(tests: LabTest[], patient: PatientInfo): Row[] {
  return tests.map((test) => {
    const latest = test.results[test.results.length - 1];
    return {
      test,
      latest,
      previous: test.results[test.results.length - 2],
      flag: flagLab(test, latest, patient),
      range: referenceRange(test.code, patient.gender, latest),
    };
  });
}

export function LabsSection({ query, patient }: { query: UseQueryResult<LabsData>; patient: PatientInfo }) {
  const [filter, setFilter] = useState<Filter>("all");
  const { birthDate, gender } = patient;
  const rows = useMemo(() => buildRows(query.data?.tests ?? [], { birthDate, gender }), [query.data, birthDate, gender]);
  const flagged = rows.filter((r) => r.flag).length;
  const [now] = useState(() => Date.now());
  const isChild = (ageAt(birthDate, now) ?? 99) < 18;

  return (
    <SectionCard
      id="labs"
      title="Lab results"
      icon={<FlaskConical className="size-4" />}
      count={query.data ? rows.length : undefined}
      subtitle={query.data && (
        <>
          {rows.length} tests · {flagged} outside the typical range at the latest result ·{" "}
          <Freshness fetchedAt={query.data.fetchedAt} />
        </>
      )}
      actions={
        <Segmented<Filter>
          label="Which lab results to show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: `All${query.data ? ` ${rows.length}` : ""}` },
            { value: "flagged", label: `Out of range${query.data ? ` ${flagged}` : ""}` },
          ]}
        />
      }
    >
      <QueryContent query={query} label="lab results" skeleton={<SkeletonRows rows={6} />}>
        {() => (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-muted">
              {isChild
                ? "Adult reference ranges don't apply to children, so numeric results are not flagged for this patient."
                : "Ranges are typical adult reference values (this server sends none), adjusted for sex where it matters. Flags apply to results taken at age 18+."}
            </p>
            <LabsTable rows={filter === "flagged" ? rows.filter((r) => r.flag) : rows} total={rows.length} patient={{ birthDate, gender }} />
          </div>
        )}
      </QueryContent>
    </SectionCard>
  );
}

function LabsTable({ rows, total, patient }: { rows: Row[]; total: number; patient: PatientInfo }) {
  const [open, setOpen] = useState<Set<string>>(new Set());

  if (total === 0) return <EmptyNote>No lab results are recorded for this patient.</EmptyNote>;
  if (rows.length === 0) return <EmptyNote>No latest lab result is outside the typical range.</EmptyNote>;

  const panels = LAB_PANELS.map((p) => ({ ...p, rows: rows.filter((r) => r.test.panel === p.id) })).filter(
    (p) => p.rows.length > 0,
  );

  return (
    <div className="max-h-[640px] overflow-auto rounded-xl border border-border">
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">Lab results grouped by panel, latest result per test</caption>
        <thead>
          <tr className="text-left text-xs text-muted">
            <Th>Test</Th>
            <Th>Latest result</Th>
            <Th className="hidden md:table-cell">Trend</Th>
            <Th className="hidden sm:table-cell">Typical range</Th>
            <Th className="hidden md:table-cell">Date</Th>
          </tr>
        </thead>
        {panels.map((panel) => {
          const last = Math.max(...panel.rows.map((r) => r.latest.time));
          return (
            <tbody key={panel.id}>
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={5}
                  className="border-b border-border bg-surface px-3 pt-4 pb-1.5 text-left text-xs font-semibold tracking-wide text-accent-text uppercase"
                >
                  {panel.label}
                  <span className="ml-2 font-normal tracking-normal text-subtle normal-case">
                    last tested {formatFhirDate(new Date(last).toISOString().slice(0, 10))}
                  </span>
                </th>
              </tr>
              {panel.rows.map((row) => {
                const key = row.test.code;
                const expanded = open.has(key);
                const toggle = () => {
                  const next = new Set(open);
                  if (expanded) next.delete(key);
                  else next.add(key);
                  setOpen(next);
                };
                return (
                  <Fragment key={key}>
                    <LabRow row={row} expanded={expanded} onToggle={row.test.results.length > 1 ? toggle : undefined} />
                    {expanded && <HistoryRow row={row} patient={patient} />}
                  </Fragment>
                );
              })}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

function Th({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={`sticky top-0 z-[1] border-b border-border bg-surface-2 px-3 py-2.5 font-medium whitespace-nowrap ${className}`}
    >
      {children}
    </th>
  );
}

function LabRow({ row, expanded, onToggle }: { row: Row; expanded: boolean; onToggle?: () => void }) {
  const { test, latest, previous, flag, range } = row;
  const unit = displayUnit(latest.unit ?? test.unit);
  return (
    <tr className="align-top hover:bg-surface-2">
      <td className="border-b border-border px-3 py-2.5">
        <div className="flex items-start gap-1.5">
          {onToggle ? (
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={expanded}
              aria-label={`${expanded ? "Hide" : "Show"} ${test.results.length} results for ${test.name}`}
              className="no-print -ml-1 rounded p-0.5 text-muted hover:bg-surface-2 hover:text-text"
            >
              <ChevronRight className={`size-4 transition-transform ${expanded ? "rotate-90" : ""}`} aria-hidden />
            </button>
          ) : (
            <span className="w-4 shrink-0" aria-hidden />
          )}
          <div className="min-w-0">
            <p className="font-medium" title={test.fullName}>
              {test.name}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {test.results.length} {test.results.length === 1 ? "result" : "results"}
              <span className="md:hidden"> · {formatFhirDate(latest.iso.slice(0, 10))}</span>
              {formatRange(range, test.decimals) && (
                <span className="block sm:hidden">Typical {formatRange(range, test.decimals)}</span>
              )}
            </p>
          </div>
        </div>
      </td>
      <td className="border-b border-border px-3 py-2.5">
        {/* A qualitative result whose flag says the same thing ("Detected") shows just the flag. */}
        {!(flag && latest.value === undefined && flag.label === latest.text) && (
          <ResultValue result={latest} decimals={test.decimals} unit={unit} />
        )}
        {flag && (
          <span className="mt-1 block">
            <FlagChip flag={flag} size="xs" />
          </span>
        )}
        {previous && latest.value !== undefined && previous.value !== undefined && (
          <span className="mt-0.5 block text-xs text-muted">
            <Delta
              latest={formatLabValue(latest.value, test.decimals)}
              previous={formatLabValue(previous.value, test.decimals)}
              up={latest.value > previous.value}
            />{" "}
            <span className="hidden sm:inline">({formatFhirDate(previous.iso.slice(0, 10))})</span>
          </span>
        )}
      </td>
      <td className="hidden border-b border-border px-3 py-2.5 md:table-cell">
        <Sparkline test={test} range={range} unit={unit} />
      </td>
      <td className="hidden border-b border-border px-3 py-2.5 text-xs whitespace-nowrap text-muted tabular sm:table-cell">
        {formatRange(range, test.decimals) ?? "—"}
      </td>
      <td className="hidden border-b border-border px-3 py-2.5 text-xs whitespace-nowrap text-muted md:table-cell">
        <time dateTime={latest.iso}>{formatFhirDate(latest.iso.slice(0, 10))}</time>
      </td>
    </tr>
  );
}

function ResultValue({ result, decimals, unit }: { result: LabResult; decimals?: number; unit: string }) {
  if (result.value === undefined) return <span className="font-medium">{result.text}</span>;
  return (
    <span className="whitespace-nowrap">
      <span className="font-semibold tabular">{formatLabValue(result.value, decimals)}</span>
      {unit && <span className="ml-1 text-xs text-muted">{unit}</span>}
    </span>
  );
}

/** Compares the values as displayed, so 110.4 vs 110.2 reads "Same as 110", not "Down from 110". */
function Delta({ latest, previous, up }: { latest: string; previous: string; up: boolean }) {
  if (latest === previous) return <span>Same as before</span>;
  return (
    <span>
      <span aria-hidden>{up ? "▲" : "▼"}</span> {up ? "Up" : "Down"} from {previous}
    </span>
  );
}

function HistoryRow({ row, patient }: { row: Row; patient: PatientInfo }) {
  const { test } = row;
  const unit = displayUnit(test.unit);
  const newestFirst = [...test.results].reverse();
  return (
    <tr>
      <td colSpan={5} className="border-b border-border bg-surface-2 px-3 py-2 pl-10">
        <ol className="flex flex-col gap-1 text-xs" aria-label={`All results for ${test.name}, newest first`}>
          {newestFirst.map((r) => {
            const flag = flagLab(test, r, patient);
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3">
                <span className="w-24 tabular">{formatFhirDate(r.iso.slice(0, 10))}</span>
                <span className="font-medium tabular">
                  {r.value !== undefined ? `${formatLabValue(r.value, test.decimals)} ${unit}` : r.text}
                </span>
                {flag && <FlagChip flag={flag} size="xs" />}
              </li>
            );
          })}
        </ol>
      </td>
    </tr>
  );
}

const W = 120;
const H = 32;
const PAD = 4;

/**
 * A small trend line of every numeric result, with the typical range shaded behind it.
 * Each point has a hover title; the expandable history row is the accessible version.
 */
function Sparkline({ test, range, unit }: { test: LabTest; range?: [number | null, number | null]; unit: string }) {
  const points = test.results.filter((r): r is LabResult & { value: number } => r.value !== undefined);
  if (points.length < 2) return <span className="text-xs text-subtle">{points.length === 1 ? "One result" : "—"}</span>;

  const values = points.map((p) => p.value);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  min -= span * 0.15;
  max += span * 0.15;
  const t0 = points[0].time;
  const t1 = points[points.length - 1].time;
  const x = (t: number) => PAD + ((t - t0) / (t1 - t0 || 1)) * (W - PAD * 2);
  const y = (v: number) => H - PAD - ((v - min) / (max - min)) * (H - PAD * 2);
  const clampY = (v: number) => Math.min(H, Math.max(0, y(v)));

  const [low, high] = range ?? [null, null];
  const bandTop = high === null ? 0 : clampY(high);
  const bandBottom = low === null ? H : clampY(low);
  const showBand = range && bandBottom > bandTop;

  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.time).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  const fmt = (v: number) => `${formatLabValue(v, test.decimals)}${unit ? ` ${unit}` : ""}`;

  return (
    <svg
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${test.name} trend: ${fmt(points[0].value)} in ${points[0].iso.slice(0, 4)} to ${fmt(last.value)} in ${last.iso.slice(0, 4)}`}
      className="overflow-visible"
    >
      {showBand && <rect x={0} y={bandTop} width={W} height={bandBottom - bandTop} fill="var(--band)" rx={2} />}
      <path d={path} fill="none" stroke="var(--series-1)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last.time)} cy={y(last.value)} r={3} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={1.5} />
      {points.map((p) => (
        <circle key={p.id} cx={x(p.time)} cy={y(p.value)} r={6} fill="transparent">
          <title>{`${formatFhirDate(p.iso.slice(0, 10))}: ${fmt(p.value)}`}</title>
        </circle>
      ))}
    </svg>
  );
}
