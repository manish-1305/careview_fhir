"use client";

import { use, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FlaskConical, GanttChart, HeartPulse, Loader2, Pill, Stethoscope } from "lucide-react";
import { ErrorAlert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { PatientFormDialog, type FormTarget } from "@/components/patients/patient-form-dialog";
import { conditionsQuery, labsQuery, medicationsQuery, patientKeys, patientQuery, vitalsQuery } from "@/lib/clinical/queries";
import { errorMessage } from "@/lib/fhir/client";
import { displayName } from "@/lib/patient/format";
import { ConditionsSection } from "./conditions-section";
import { LabsSection } from "./labs-section";
import { MedicationsSection } from "./medications-section";
import { PatientHeader } from "./patient-header";
import { TimelineSection } from "./timeline-section";
import { VisitBriefCard } from "./visit-brief-card";
import { VitalsSection } from "./vitals-section";

/**
 * The patient page. Demographics come back in ~0.2 s; each clinical section
 * loads on its own (15-60 s each on the challenge server) and renders as soon as
 * its data arrives. All five requests start immediately, in parallel.
 */
export function PatientDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const client = useQueryClient();
  const toast = useToast();
  const [formTarget, setFormTarget] = useState<FormTarget | null>(null);

  const patient = useQuery(patientQuery(id));
  const vitals = useQuery(vitalsQuery(id));
  const conditions = useQuery(conditionsQuery(id));
  const medications = useQuery(medicationsQuery(id));
  const labs = useQuery(labsQuery(id));

  if (patient.isPending) return <PatientDetailsSkeleton />;
  if (patient.isError) {
    return (
      <ErrorAlert
        title="Could not load this patient"
        message={errorMessage(patient.error)}
        onRetry={() => void patient.refetch()}
      />
    );
  }

  const record = patient.data.patient;

  return (
    <div className="flex flex-col gap-5">
      <PatientHeader
        patient={record}
        conditions={conditions}
        medications={medications}
        vitals={vitals}
        onEdit={() => setFormTarget({ mode: "edit", id, name: displayName(record) })}
      />

      <VisitBriefCard
        birthDate={record.birthDate}
        gender={record.gender}
        vitals={vitals}
        labs={labs}
        conditions={conditions}
        medications={medications}
      />

      <SectionNav
        items={[
          { href: "#vitals", label: "Vitals", icon: <HeartPulse className="size-3.5" />, loading: vitals.isPending },
          {
            href: "#labs",
            label: "Labs",
            icon: <FlaskConical className="size-3.5" />,
            loading: labs.isPending,
            count: labs.data?.tests.length,
          },
          {
            href: "#conditions",
            label: "Conditions",
            icon: <Stethoscope className="size-3.5" />,
            loading: conditions.isPending,
            count: conditions.data?.conditions.filter((c) => c.active).length,
          },
          {
            href: "#medications",
            label: "Medications",
            icon: <Pill className="size-3.5" />,
            loading: medications.isPending,
            count: medications.data?.medications.filter((m) => m.active).length,
          },
          { href: "#timeline", label: "Timeline", icon: <GanttChart className="size-3.5" />, loading: false },
        ]}
      />

      <VitalsSection query={vitals} birthDate={record.birthDate} />

      <LabsSection query={labs} patient={record} />

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <ConditionsSection query={conditions} />
        <MedicationsSection query={medications} />
      </div>

      <TimelineSection conditions={conditions} medications={medications} vitals={vitals} />

      <PatientFormDialog
        target={formTarget}
        onClose={() => setFormTarget(null)}
        onSaved={(saved) => {
          setFormTarget(null);
          toast(`${displayName(saved)} updated.`);
          client.setQueryData(patientKeys.patient(id), (old: typeof patient.data) => ({
            patient: saved,
            etag: old?.etag ?? null,
          }));
          void client.invalidateQueries({ queryKey: patientKeys.patient(id), exact: true });
        }}
      />
    </div>
  );
}

function SectionNav({
  items,
}: {
  items: { href: string; label: string; icon: React.ReactNode; loading: boolean; count?: number }[];
}) {
  return (
    <nav
      aria-label="Patient sections"
      className="sticky top-14 z-10 -mx-4 overflow-x-auto border-y border-border bg-bg/90 px-4 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:border"
    >
      <ul className="flex gap-1">
        {items.map((item) => (
          <li key={item.href}>
            <a
              href={item.href}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted hover:bg-surface-2 hover:text-text"
            >
              <span aria-hidden>{item.icon}</span>
              {item.label}
              {item.loading ? (
                <Loader2 className="size-3 animate-spin text-subtle" aria-label="loading" />
              ) : (
                typeof item.count === "number" && (
                  <span className="rounded-full bg-surface-2 px-1.5 text-xs tabular">{item.count}</span>
                )
              )}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function PatientDetailsSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading patient">
      <div className="skeleton h-5 w-28" />
      <div className="flex items-center gap-5 rounded-2xl border border-border bg-surface p-6">
        <div className="skeleton size-16 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <div className="skeleton h-7 w-64" />
          <div className="skeleton h-4 w-80" />
        </div>
      </div>
      <div className="skeleton h-11" />
      <div className="skeleton h-96 rounded-2xl" />
    </div>
  );
}
