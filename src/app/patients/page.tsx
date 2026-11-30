import type { Metadata } from "next";
import { Suspense } from "react";
import { PatientsView, TableSkeleton } from "@/components/patients/patients-view";

export const metadata: Metadata = { title: "Patients · CareView" };

export default function PatientsPage() {
  // PatientsView reads ?q= from the URL, so it renders inside a Suspense boundary.
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Patients</h1>
            <p className="mt-1 text-sm text-muted">Loading patients from the FHIR server…</p>
          </div>
          <div className="skeleton h-11 w-full" />
          <TableSkeleton />
        </div>
      }
    >
      <PatientsView />
    </Suspense>
  );
}
