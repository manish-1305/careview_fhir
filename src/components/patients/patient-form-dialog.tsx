"use client";

import { useCallback, useEffect, useState } from "react";
import type { Patient } from "fhir/r4";
import { Dialog } from "@/components/ui/dialog";
import { ErrorAlert } from "@/components/ui/alert";
import { errorMessage, isAbortError } from "@/lib/fhir/client";
import { createPatient, getPatient, updatePatient } from "@/lib/fhir/patients";
import { displayName } from "@/lib/patient/format";
import { buildPatient, toFormValues } from "@/lib/patient/mapper";
import type { PatientFormValues } from "@/lib/patient/schema";
import { PatientForm } from "./patient-form";

export type FormTarget = { mode: "create" } | { mode: "edit"; id: string; name: string };

interface PatientFormDialogProps {
  target: FormTarget | null;
  onClose: () => void;
  onSaved: (patient: Patient, mode: FormTarget["mode"]) => void;
}

export function PatientFormDialog({ target, onClose, onSaved }: PatientFormDialogProps) {
  const isEdit = target?.mode === "edit";
  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      title={isEdit ? "Edit patient" : "New patient"}
      description={isEdit ? `Update details for ${target.name}.` : "Add a patient record to the FHIR server."}
    >
      {target?.mode === "create" && <CreateBody onClose={onClose} onSaved={onSaved} />}
      {target?.mode === "edit" && <EditBody key={target.id} id={target.id} onClose={onClose} onSaved={onSaved} />}
    </Dialog>
  );
}

interface BodyProps {
  onClose: () => void;
  onSaved: PatientFormDialogProps["onSaved"];
}

function CreateBody({ onClose, onSaved }: BodyProps) {
  const [serverError, setServerError] = useState<string | null>(null);

  async function submit(values: PatientFormValues) {
    setServerError(null);
    try {
      const saved = await createPatient(buildPatient(values));
      onSaved(saved, "create");
    } catch (error) {
      setServerError(errorMessage(error));
    }
  }

  return (
    <PatientForm
      defaultValues={toFormValues()}
      submitLabel="Create patient"
      onSubmit={submit}
      onCancel={onClose}
      footer={serverError && <ErrorAlert title="Could not create the patient" message={serverError} />}
    />
  );
}

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; patient: Patient; etag: string | null };

/**
 * Loads the latest version of the patient before editing (the list may be
 * stale), then PUTs the merged resource back with If-Match.
 */
function EditBody({ id, onClose, onSaved }: BodyProps & { id: string }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [serverError, setServerError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getPatient(id, controller.signal)
      .then(({ patient, etag }) => setState({ status: "ready", patient, etag }))
      .catch((error) => {
        if (!isAbortError(error)) setState({ status: "error", message: errorMessage(error) });
      });
    return () => controller.abort();
  }, [id, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  if (state.status === "loading") return <FormSkeleton />;
  if (state.status === "error") {
    return <ErrorAlert title="Could not load this patient" message={state.message} onRetry={retry} />;
  }

  const { patient, etag } = state;

  async function submit(values: PatientFormValues) {
    setServerError(null);
    try {
      const saved = await updatePatient(buildPatient(values, patient), etag);
      onSaved(saved, "edit");
    } catch (error) {
      setServerError(errorMessage(error));
    }
  }

  return (
    <PatientForm
      defaultValues={toFormValues(patient)}
      submitLabel="Save changes"
      onSubmit={submit}
      onCancel={onClose}
      footer={
        serverError && (
          <ErrorAlert title={`Could not save ${displayName(patient)}`} message={serverError} />
        )
      }
    />
  );
}

function FormSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading patient">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="skeleton h-16" />
        <div className="skeleton h-16" />
      </div>
      <div className="skeleton h-16" />
      <div className="skeleton h-16 sm:w-56" />
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <div className="skeleton h-10 w-20" />
        <div className="skeleton h-10 w-32" />
      </div>
    </div>
  );
}
