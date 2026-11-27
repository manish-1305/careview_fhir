"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { displayDelta, displayUnit, displayValue, chartValue, readingDate } from "@/lib/clinical/format-vitals";
import type { UnitSystem } from "@/lib/clinical/units";
import { flagReading, VITALS, type VitalKind, type VitalReading } from "@/lib/clinical/vitals";
import { FlagChip } from "./flag-chip";

interface VitalTilesProps {
  byKind: Record<VitalKind, VitalReading[]>;
  birthDate: string | undefined;
  system: UnitSystem;
  onSelect: (kind: VitalKind) => void;
}

/** Latest value per vital: the "at a glance" row above the charts. */
export function VitalTiles({ byKind, birthDate, system, onSelect }: VitalTilesProps) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" aria-label="Latest vital signs">
      {VITALS.map((def) => {
        const readings = byKind[def.kind];
        const latest = readings[readings.length - 1];
        const previous = readings[readings.length - 2];
        const flag = latest ? flagReading(latest, birthDate) : null;
        const delta = latest ? displayDelta(def, latest, previous, system) : null;
        const DeltaIcon = delta?.direction === "up" ? ArrowUpRight : delta?.direction === "down" ? ArrowDownRight : ArrowRight;
        const spark = readings.slice(-12).map((r) => chartValue(def, r.value, system));

        return (
          <li key={def.kind}>
            <button
              type="button"
              onClick={() => onSelect(def.kind)}
              disabled={!latest}
              className="group flex h-full w-full flex-col gap-1.5 rounded-xl border border-border bg-surface p-3 text-left transition-colors hover:border-accent hover:bg-surface-2 disabled:cursor-default disabled:hover:border-border disabled:hover:bg-surface"
              aria-label={
                latest
                  ? `${def.label}: ${displayValue(def, latest, system)} ${displayUnit(def, system)} on ${readingDate(latest.iso)}${flag ? `, ${flag.label}` : ""}. Show chart.`
                  : `${def.label}: no readings`
              }
            >
              <span className="flex items-center justify-between gap-2 text-xs font-medium text-muted">
                {def.label}
                {spark.length > 1 && <Sparkline values={spark} />}
              </span>
              {latest ? (
                <>
                  <span className="flex items-baseline gap-1">
                    <span className="text-xl font-semibold tracking-tight">{displayValue(def, latest, system)}</span>
                    <span className="text-xs text-muted">{displayUnit(def, system)}</span>
                  </span>
                  <span className="flex min-h-5 flex-wrap items-center gap-1.5">
                    {flag && <FlagChip flag={flag} size="xs" />}
                    {delta && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-muted">
                        <DeltaIcon className="size-3" aria-hidden />
                        {delta.text}
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] text-subtle">{readingDate(latest.iso)}</span>
                </>
              ) : (
                <span className="py-2 text-sm text-subtle">No readings</span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** 12-point trend in the de-emphasis gray, latest point in the accent. */
function Sparkline({ values }: { values: (number | undefined)[] }) {
  const points = values.filter((v): v is number => v !== undefined);
  if (points.length < 2) return null;
  const w = 56;
  const h = 18;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const xy = points.map((v, i) => [(i / (points.length - 1)) * (w - 4) + 2, h - 2 - ((v - min) / span) * (h - 4)]);
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="shrink-0 overflow-visible">
      <polyline
        points={xy.map(([x, y]) => `${x},${y}`).join(" ")}
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={lx} cy={ly} r={2.5} fill="var(--series-1)" />
    </svg>
  );
}
