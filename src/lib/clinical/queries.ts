import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { Condition, Medication, MedicationRequest, Observation } from "fhir/r4";
import { getPatient } from "@/lib/fhir/patients";
import { resourcesOf, searchAll } from "@/lib/fhir/search-all";
import { conditionsSearchPath, parseConditions } from "./conditions";
import { labsSearchPath, parseLabs } from "./labs";
import { medicationsSearchPath, parseMedications } from "./medications";
import { parseVitals, vitalsSearchPath } from "./vitals";

/** Clinical data here is read-only and slow to fetch: keep it for the session, refresh after 5 min. */
const CLINICAL = { staleTime: 5 * 60_000, gcTime: 60 * 60_000 } as const;

export const patientKeys = {
  patient: (id: string) => ["patient", id] as const,
  vitals: (id: string) => ["patient", id, "vitals"] as const,
  conditions: (id: string) => ["patient", id, "conditions"] as const,
  medications: (id: string) => ["patient", id, "medications"] as const,
  labs: (id: string) => ["patient", id, "labs"] as const,
};

export const patientQuery = (id: string) =>
  queryOptions({
    queryKey: patientKeys.patient(id),
    queryFn: ({ signal }) => getPatient(id, signal),
    staleTime: 30_000,
  });

export const vitalsQuery = (id: string) =>
  queryOptions({
    queryKey: patientKeys.vitals(id),
    queryFn: async ({ signal }) => {
      const { entries, fetchedAt } = await searchAll(vitalsSearchPath(id), signal);
      return { readings: parseVitals(resourcesOf<Observation>(entries, "Observation")), fetchedAt };
    },
    ...CLINICAL,
  });

export const conditionsQuery = (id: string) =>
  queryOptions({
    queryKey: patientKeys.conditions(id),
    queryFn: async ({ signal }) => {
      const { entries, fetchedAt } = await searchAll(conditionsSearchPath(id), signal);
      return { conditions: parseConditions(resourcesOf<Condition>(entries, "Condition")), fetchedAt };
    },
    ...CLINICAL,
  });

export const medicationsQuery = (id: string) =>
  queryOptions({
    queryKey: patientKeys.medications(id),
    queryFn: async ({ signal }) => {
      const { entries, fetchedAt } = await searchAll(medicationsSearchPath(id), signal);
      return {
        medications: parseMedications(
          resourcesOf<MedicationRequest>(entries, "MedicationRequest"),
          resourcesOf<Medication>(entries, "Medication"),
        ),
        fetchedAt,
      };
    },
    ...CLINICAL,
  });

export const labsQuery = (id: string) =>
  queryOptions({
    queryKey: patientKeys.labs(id),
    queryFn: async ({ signal }) => {
      const { entries, fetchedAt } = await searchAll(labsSearchPath(id), signal);
      return { tests: parseLabs(resourcesOf<Observation>(entries, "Observation")), fetchedAt };
    },
    ...CLINICAL,
  });

/** Starts loading a patient's page before the click lands (hover / focus on a list row). */
export function prefetchPatientDetails(client: QueryClient, id: string) {
  void client.prefetchQuery(patientQuery(id));
  void client.prefetchQuery(medicationsQuery(id));
  void client.prefetchQuery(conditionsQuery(id));
  void client.prefetchQuery(vitalsQuery(id));
  void client.prefetchQuery(labsQuery(id));
}
