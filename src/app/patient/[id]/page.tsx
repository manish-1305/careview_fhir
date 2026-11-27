import { Suspense } from "react";
import { PatientDetails, PatientDetailsSkeleton } from "@/components/patient-details/patient-details";

export default function PatientPage({ params }: PageProps<"/patient/[id]">) {
  // The id (and ?view / ?range) are only known at request time, so they are read inside Suspense.
  return (
    <Suspense fallback={<PatientDetailsSkeleton />}>
      <PatientDetails params={params} />
    </Suspense>
  );
}
