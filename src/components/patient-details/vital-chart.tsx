"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { axisUnit, chartValue, formatNumber, readingDate } from "@/lib/clinical/format-vitals";
import { convert, type UnitSystem } from "@/lib/clinical/units";
import { flagReading, type VitalDef, type VitalFlag, type VitalReading } from "@/lib/clinical/vitals";
import { niceScale } from "@/lib/clinical/scale";
import { FlagChip } from "./flag-chip";

interface Point {
  t: number;
  iso: string;
  v?: number;
  v2?: number;
  flag: VitalFlag | null;
}

interface VitalChartProps {
  def: VitalDef;
  readings: VitalReading[];
  domain: [number, number];
  system: UnitSystem;
  birthDate: string | undefined;
  /** Readings exist, just not in the selected range. */
  hasOlder: boolean;
  showBand: boolean;
}

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const YEAR_MS = 365.25 * 24 * 3600 * 1000;

/** Clean time ticks: whole years for long spans, quarters for short ones; at most ~6. */
function timeTicks([start, end]: [number, number]): { ticks: number[]; format: (t: number) => string } {
  const span = end - start;
  if (span > 2 * YEAR_MS) {
    const first = new Date(start).getUTCFullYear() + 1;
    const last = new Date(end).getUTCFullYear();
    const step = Math.max(1, Math.ceil((last - first + 1) / 6));
    const ticks: number[] = [];
    for (let y = first; y <= last; y += step) ticks.push(Date.UTC(y, 0, 1));
    return { ticks, format: (t) => String(new Date(t).getUTCFullYear()) };
  }
  const ticks: number[] = [];
  const d = new Date(start);
  let m = d.getUTCMonth() - (d.getUTCMonth() % 3) + 3;
  let y = d.getUTCFullYear();
  const months = Math.max(3, Math.ceil(span / (YEAR_MS / 12) / 6 / 3) * 3);
  for (;;) {
    if (m >= 12) {
      y += Math.floor(m / 12);
      m %= 12;
    }
    const t = Date.UTC(y, m, 1);
    if (t > end) break;
    ticks.push(t);
    m += months;
  }
  return { ticks, format: (t) => `${MONTH[new Date(t).getUTCMonth()]} ’${String(new Date(t).getUTCFullYear()).slice(2)}` };
}

export function VitalChart({ def, readings, domain, system, birthDate, hasOlder, showBand }: VitalChartProps) {
  const isBp = def.kind === "bp";
  const unit = axisUnit(def, system);
  const data: Point[] = readings.map((r) => ({
    t: r.time,
    iso: r.iso,
    v: chartValue(def, r.value, system),
    v2: isBp ? chartValue(def, r.value2, system) : undefined,
    flag: flagReading(r, birthDate),
  }));

  const band =
    showBand && def.band
      ? ([convert(def.band[0], def.dimension, system), convert(def.band[1], def.dimension, system)] as [number, number])
      : undefined;
  const values = data.flatMap((p) => [p.v, p.v2]).filter((v): v is number => v !== undefined);
  const minSpan = def.kind === "temperature" ? 2 : def.kind === "bmi" ? 4 : def.kind === "spo2" ? 10 : 8;
  const y = values.length
    ? niceScale(isBp && showBand ? [...values, 80, 120] : values, band, minSpan, def.kind === "spo2" ? 100 : undefined)
    : { domain: [0, 1] as [number, number], ticks: [0, 1] };
  const { ticks, format } = timeTicks(domain);

  return (
    <article
      id={`chart-${def.kind}`}
      className="scroll-mt-36 rounded-xl border border-border bg-surface p-3 sm:p-4"
      aria-label={`${def.label} chart`}
    >
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-sm font-semibold">
          {def.label} <span className="font-normal text-muted">{unit}</span>
        </h3>
        <div className="flex items-center gap-3 text-xs text-muted">
          {isBp && (
            <span className="flex items-center gap-3" aria-label="Legend">
              <LegendKey color="var(--series-1)" label="Systolic" />
              <LegendKey color="var(--series-2)" label="Diastolic" />
            </span>
          )}
          <span className="tabular">
            {data.length} {data.length === 1 ? "reading" : "readings"}
          </span>
        </div>
      </header>

      {data.length === 0 ? (
        <p className="grid h-[180px] place-items-center rounded-lg bg-surface-2 text-sm text-subtle">
          {hasOlder ? "No readings in this period" : "No readings recorded"}
        </p>
      ) : (
        <div className="h-[180px]" role="img" aria-label={chartSummary(def, data, unit)}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} syncId="vitals" syncMethod="value" margin={{ top: 8, right: isBp ? 34 : 12, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              {band && <ReferenceArea y1={band[0]} y2={band[1]} fill="var(--band)" fillOpacity={1} stroke="none" ifOverflow="extendDomain" />}
              {isBp && showBand && (
                <>
                  <ReferenceLine y={120} stroke="var(--series-1)" strokeOpacity={0.35} label={refLabel("120")} />
                  <ReferenceLine y={80} stroke="var(--series-2)" strokeOpacity={0.35} label={refLabel("80")} />
                </>
              )}
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={domain}
                ticks={ticks}
                tickFormatter={format}
                tick={{ fontSize: 11, fill: "var(--subtle)" }}
                tickLine={false}
                axisLine={{ stroke: "var(--border-strong)" }}
                allowDataOverflow
              />
              <YAxis
                domain={y.domain}
                ticks={y.ticks}
                width={38}
                tick={{ fontSize: 11, fill: "var(--subtle)" }}
                tickLine={false}
                axisLine={false}
                className="tabular"
              />
              <Tooltip
                content={(props) => <ChartTooltip {...props} def={def} system={system} unit={unit} />}
                cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
                isAnimationActive={false}
              />
              <Line
                dataKey="v"
                name={isBp ? "Systolic" : def.label}
                stroke="var(--series-1)"
                strokeWidth={2}
                dot={{ r: 4, fill: "var(--series-1)", stroke: "var(--surface)", strokeWidth: 2 }}
                activeDot={{ r: 6, fill: "var(--series-1)", stroke: "var(--surface)", strokeWidth: 2 }}
                isAnimationActive={false}
                connectNulls
              />
              {isBp && (
                <Line
                  dataKey="v2"
                  name="Diastolic"
                  stroke="var(--series-2)"
                  strokeWidth={2}
                  dot={{ r: 4, fill: "var(--series-2)", stroke: "var(--surface)", strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: "var(--series-2)", stroke: "var(--surface)", strokeWidth: 2 }}
                  isAnimationActive={false}
                  connectNulls
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </article>
  );
}

function refLabel(text: string) {
  return { value: text, position: "right" as const, fontSize: 10, fill: "var(--subtle)" };
}

function LegendKey({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-0.5 w-3.5 rounded-full" style={{ background: color }} aria-hidden />
      {label}
    </span>
  );
}

function ChartTooltip({
  active,
  payload,
  def,
  system,
  unit,
}: TooltipContentProps & { def: VitalDef; system: UnitSystem; unit: string }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as Point;
  const isBp = def.kind === "bp";
  return (
    <div className="min-w-36 rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-dialog">
      <p className="mb-1 text-muted">{readingDate(point.iso)}</p>
      {isBp ? (
        <>
          <TooltipRow color="var(--series-1)" value={formatNumber(def, point.v, system)} unit={unit} label="Systolic" />
          <TooltipRow color="var(--series-2)" value={formatNumber(def, point.v2, system)} unit={unit} label="Diastolic" />
        </>
      ) : (
        <TooltipRow color="var(--series-1)" value={formatNumber(def, point.v, system)} unit={unit} />
      )}
      {point.flag && (
        <div className="mt-1.5">
          <FlagChip flag={point.flag} size="xs" />
        </div>
      )}
    </div>
  );
}

function TooltipRow({ color, value, unit, label }: { color: string; value: string; unit: string; label?: string }) {
  return (
    <p className="flex items-center gap-2">
      <span className="h-0.5 w-3 rounded-full" style={{ background: color }} aria-hidden />
      <span className="text-sm font-semibold text-text tabular">{value}</span>
      <span className="text-muted">{unit}</span>
      {label && <span className="ml-auto pl-2 text-muted">{label}</span>}
    </p>
  );
}

function chartSummary(def: VitalDef, data: Point[], unit: string): string {
  const last = data[data.length - 1];
  const first = data[0];
  const value = (p: Point) => (def.kind === "bp" ? `${p.v}/${p.v2}` : `${p.v}`);
  return `${def.label}, ${data.length} readings from ${readingDate(first.iso)} to ${readingDate(last.iso)}. Latest ${value(last)} ${unit}. Use the table view for every value.`;
}
