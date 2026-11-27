"use client";

import { axisUnit, displayValue, readingDate } from "@/lib/clinical/format-vitals";
import type { UnitSystem } from "@/lib/clinical/units";
import { flagReading, VITALS, type Visit } from "@/lib/clinical/vitals";
import { FlagIcon } from "./flag-chip";

/**
 * Table view as a clinical flowsheet: one row per visit, one column per vital.
 * Every reading's date and value is here, so it is also the chart's accessible alternative.
 */
export function VitalsFlowsheet({ visits, system, birthDate }: { visits: Visit[]; system: UnitSystem; birthDate?: string }) {
  return (
    <div className="max-h-[560px] overflow-auto rounded-xl border border-border">
      <table className="w-full min-w-[760px] border-separate border-spacing-0 text-sm">
        <caption className="sr-only">Vital signs by visit, newest first</caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky top-0 left-0 z-20 border-b border-border bg-surface-2 px-3 py-2.5 text-left text-xs font-medium text-muted"
            >
              Date
            </th>
            {VITALS.map((def) => (
              <th
                key={def.kind}
                scope="col"
                className="sticky top-0 z-10 border-b border-border bg-surface-2 px-3 py-2.5 text-right text-xs font-medium whitespace-nowrap text-muted"
              >
                {def.label}
                <span className="block font-normal text-subtle">
                  {def.kind === "height" && system === "us" ? "ft/in" : axisUnit(def, system)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visits.map((visit) => (
            <tr key={visit.key} className="hover:bg-surface-2">
              <th
                scope="row"
                className="sticky left-0 z-10 border-b border-border bg-surface px-3 py-2 text-left font-medium whitespace-nowrap"
              >
                <time dateTime={visit.iso}>{readingDate(visit.iso)}</time>
              </th>
              {VITALS.map((def) => {
                const reading = visit.readings[def.kind];
                const flag = reading ? flagReading(reading, birthDate) : null;
                return (
                  <td key={def.kind} className="border-b border-border px-3 py-2 text-right whitespace-nowrap tabular">
                    {reading ? (
                      <span className="inline-flex items-center justify-end gap-1">
                        {flag && <FlagIcon flag={flag} />}
                        <span className={flag ? "font-semibold" : undefined}>{displayValue(def, reading, system)}</span>
                      </span>
                    ) : (
                      <span className="text-subtle" aria-label="not recorded">
                        —
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
