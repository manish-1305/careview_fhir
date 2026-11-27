"use client";

import { useMemo, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { HeartPulse, LineChart as LineChartIcon, Table2 } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { useUrlState } from "@/lib/use-url-state";
import {
  ageAt,
  groupVisits,
  RANGE_PRESETS,
  rangeStart,
  readingsByKind,
  VITALS,
  type RangeId,
  type VitalKind,
  type VitalReading,
} from "@/lib/clinical/vitals";
import { useUnits } from "./units-context";
import { EmptyNote, Freshness, QueryContent, SectionCard } from "./section-card";
import { VitalChart } from "./vital-chart";
import { VitalTiles } from "./vital-tiles";
import { VitalsFlowsheet } from "./vitals-flowsheet";

type View = "chart" | "table";
const VIEWS = ["chart", "table"] as const;
const RANGES = RANGE_PRESETS.map((p) => p.id);

interface VitalsData {
  readings: VitalReading[];
  fetchedAt: number;
}

export function VitalsSection({
  query,
  birthDate,
}: {
  query: UseQueryResult<VitalsData>;
  birthDate: string | undefined;
}) {
  const [view, setView] = useUrlState<View>("view", VIEWS, "chart");
  const [range, setRange] = useUrlState<RangeId>("range", RANGES, "all");
  const { system, setSystem } = useUnits();
  const [now] = useState(() => Date.now());
  const isChild = (ageAt(birthDate, now) ?? 99) < 18;

  return (
    <SectionCard
      id="vitals"
      title="Vital signs"
      icon={<HeartPulse className="size-4" />}
      subtitle={
        <>
          <Freshness fetchedAt={query.data?.fetchedAt} />
          {query.data && " · "}
          {isChild
            ? "Adult reference ranges are not applied: patient is under 18."
            : "Shaded band = typical adult range. Flags apply to readings taken at age 18+."}
        </>
      }
      actions={
        <>
          <Segmented<View>
            label="Vitals view"
            value={view}
            onChange={setView}
            options={[
              {
                value: "chart",
                label: (
                  <>
                    <LineChartIcon className="size-3.5" aria-hidden /> Charts
                  </>
                ),
              },
              {
                value: "table",
                label: (
                  <>
                    <Table2 className="size-3.5" aria-hidden /> Table
                  </>
                ),
              },
            ]}
          />
          <Segmented<RangeId>
            label="Time range"
            value={range}
            onChange={setRange}
            options={RANGE_PRESETS.map((p) => ({
              value: p.id,
              label: p.label,
              title: p.years ? `Last ${p.years} year${p.years > 1 ? "s" : ""} of readings` : "All readings",
            }))}
          />
          <Segmented<"metric" | "us">
            label="Units"
            value={system}
            onChange={setSystem}
            options={[
              { value: "metric", label: "Metric", title: "Metric units (°C, kg, cm)" },
              { value: "us", label: "US", title: "US units (°F, lb, ft/in)" },
            ]}
          />
        </>
      }
    >
      <QueryContent query={query} label="vital signs" skeleton={<VitalsSkeleton />}>
        {(data) => (
          <VitalsBody
            readings={data.readings}
            view={view}
            range={range}
            birthDate={birthDate}
            showBand={!isChild}
            onShowChart={(kind) => {
              setView("chart");
              requestAnimationFrame(() =>
                document.getElementById(`chart-${kind}`)?.scrollIntoView({ behavior: "smooth", block: "start" }),
              );
            }}
          />
        )}
      </QueryContent>
    </SectionCard>
  );
}

function VitalsBody({
  readings,
  view,
  range,
  birthDate,
  showBand,
  onShowChart,
}: {
  readings: VitalReading[];
  view: View;
  range: RangeId;
  birthDate: string | undefined;
  showBand: boolean;
  onShowChart: (kind: VitalKind) => void;
}) {
  const { system } = useUnits();
  const allByKind = useMemo(() => readingsByKind(readings), [readings]);
  const start = rangeStart(readings, range);
  const inRange = useMemo(() => (start === null ? readings : readings.filter((r) => r.time >= start)), [readings, start]);
  const byKind = useMemo(() => readingsByKind(inRange), [inRange]);
  const visits = useMemo(() => groupVisits(inRange), [inRange]);

  if (readings.length === 0) {
    return <EmptyNote>No vital signs are recorded for this patient.</EmptyNote>;
  }

  // One time axis shared by every chart, so the same visit lines up vertically and the crosshair syncs.
  const first = start ?? inRange[0]?.time ?? readings[0].time;
  const last = inRange[inRange.length - 1]?.time ?? readings[readings.length - 1].time;
  const pad = Math.max((last - first) * 0.03, 15 * 24 * 3600 * 1000);
  const domain: [number, number] = [first - pad, last + pad];

  return (
    <div className="flex flex-col gap-5">
      <VitalTiles byKind={allByKind} birthDate={birthDate} system={system} onSelect={onShowChart} />

      {view === "chart" ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {VITALS.map((def) => (
            <VitalChart
              key={def.kind}
              def={def}
              readings={byKind[def.kind]}
              domain={domain}
              system={system}
              birthDate={birthDate}
              hasOlder={allByKind[def.kind].length > 0}
              showBand={showBand}
            />
          ))}
        </div>
      ) : visits.length === 0 ? (
        <EmptyNote>No readings in this period.</EmptyNote>
      ) : (
        <VitalsFlowsheet visits={visits} system={system} birthDate={birthDate} />
      )}
    </div>
  );
}

function VitalsSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="skeleton h-[104px] rounded-xl" />
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="skeleton h-[230px] rounded-xl" />
        ))}
      </div>
    </div>
  );
}
