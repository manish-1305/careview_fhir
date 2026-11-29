"use client";

import Link from "next/link";
import type { Patient } from "fhir/r4";
import type { UseQueryResult } from "@tanstack/react-query";
import { ArrowLeft, CalendarClock, FlaskConical, Loader2, Pencil, Pill, Printer, Stethoscope, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ConditionItem } from "@/lib/clinical/conditions";
import type { MedicationGroup } from "@/lib/clinical/medications";
import { readingDate } from "@/lib/clinical/format-vitals";
import { countFlaggedLabs, type LabTest } from "@/lib/clinical/labs";
import { flagReading, groupVisits, type VitalReading } from "@/lib/clinical/vitals";
import {
  displayGender,
  displayName,
  formatAgeLong,
  formatFhirDate,
  initials,
  medicalRecordNumber,
} from "@/lib/patient/format";

interface PatientHeaderProps {
  patient: Patient;
  conditions: UseQueryResult<{ conditions: ConditionItem[] }>;
  medications: UseQueryResult<{ medications: MedicationGroup[] }>;
  vitals: UseQueryResult<{ readings: VitalReading[] }>;
  labs: UseQueryResult<{ tests: LabTest[] }>;
  onEdit: () => void;
}

export function PatientHeader({ patient, conditions, medications, vitals, labs, onEdit }: PatientHeaderProps) {
  const name = displayName(patient);
  const born = formatFhirDate(patient.birthDate);
  const age = formatAgeLong(patient.birthDate);
  const mrn = medicalRecordNumber(patient);

  const activeProblems = conditions.data?.conditions.filter((c) => c.active && c.type === "disorder").length;
  const activeMeds = medications.data?.medications.filter((m) => m.active).length;
  const lastVisit = vitals.data ? groupVisits(vitals.data.readings)[0] : undefined;
  const flagsAtLastVisit = lastVisit
    ? Object.values(lastVisit.readings).filter((r) => r && flagReading(r, patient.birthDate)).length
    : 0;
  const flaggedLabs = labs.data ? countFlaggedLabs(labs.data.tests, patient) : 0;

  return (
    <div className="flex flex-col gap-4">
      <Link href="/" className="no-print inline-flex w-fit items-center gap-1.5 rounded-md text-sm text-muted hover:text-text">
        <ArrowLeft className="size-4" aria-hidden />
        All patients
      </Link>

      <section
        aria-label="Demographics"
        className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <span
            className="grid size-16 shrink-0 place-items-center rounded-full bg-accent-soft text-xl font-semibold text-accent-text"
            aria-hidden
          >
            {initials(patient)}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
            <dl className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <div className="flex gap-1.5">
                <dt className="text-muted">Gender</dt>
                <dd className="font-medium">{displayGender(patient.gender)}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted">Date of birth</dt>
                <dd className="font-medium">
                  {born ?? "Not recorded"}
                  {age && <span className="ml-1 font-normal text-muted">({age})</span>}
                </dd>
              </div>
              {mrn && (
                <div className="flex min-w-0 gap-1.5">
                  <dt className="text-muted">MRN</dt>
                  <dd className="max-w-56 truncate font-mono text-xs leading-5" title={mrn}>
                    {mrn}
                  </dd>
                </div>
              )}
            </dl>
          </div>
          <div className="no-print flex gap-2">
            <Button variant="secondary" onClick={() => window.print()} aria-label="Print patient summary">
              <Printer className="size-4" aria-hidden />
              <span className="hidden lg:inline">Print</span>
            </Button>
            <Button variant="secondary" onClick={onEdit}>
              <Pencil className="size-4" aria-hidden />
              Edit details
            </Button>
          </div>
        </div>

        <ul className="flex flex-wrap gap-2 border-t border-border pt-4" aria-label="Summary">
          <SummaryChip
            icon={<Stethoscope className="size-3.5" />}
            loading={conditions.isPending}
            text={activeProblems === undefined ? null : `${activeProblems} active ${activeProblems === 1 ? "problem" : "problems"}`}
            href="#conditions"
          />
          <SummaryChip
            icon={<Pill className="size-3.5" />}
            loading={medications.isPending}
            text={activeMeds === undefined ? null : `${activeMeds} current ${activeMeds === 1 ? "medication" : "medications"}`}
            href="#medications"
          />
          <SummaryChip
            icon={<CalendarClock className="size-3.5" />}
            loading={vitals.isPending}
            text={vitals.data ? (lastVisit ? `Last vitals ${readingDate(lastVisit.iso)}` : "No vitals recorded") : null}
            href="#vitals"
          />
          {flagsAtLastVisit > 0 && (
            <SummaryChip
              icon={<TriangleAlert className="size-3.5 text-status-serious" />}
              loading={false}
              text={`${flagsAtLastVisit} ${flagsAtLastVisit === 1 ? "vital" : "vitals"} outside typical range at last visit`}
              href="#vitals"
            />
          )}
          {flaggedLabs > 0 && (
            <SummaryChip
              icon={<FlaskConical className="size-3.5 text-status-serious" />}
              loading={false}
              text={`${flaggedLabs} lab ${flaggedLabs === 1 ? "result" : "results"} outside typical range`}
              href="#labs"
            />
          )}
        </ul>
      </section>
    </div>
  );
}

function SummaryChip({
  icon,
  text,
  loading,
  href,
}: {
  icon: React.ReactNode;
  text: string | null;
  loading: boolean;
  href: string;
}) {
  if (!loading && text === null) return null;
  return (
    <li>
      <a
        href={href}
        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-medium hover:border-accent"
      >
        <span className="text-muted" aria-hidden>
          {icon}
        </span>
        {loading ? (
          <span className="inline-flex items-center gap-1 text-muted">
            <Loader2 className="size-3 animate-spin" aria-hidden /> Loading…
          </span>
        ) : (
          text
        )}
      </a>
    </li>
  );
}
