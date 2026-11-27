"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { describedBy, Field, inputClass } from "@/components/ui/field";
import { formatAgeLong, GENDER_LABELS, todayIso } from "@/lib/patient/format";
import {
  GENDERS,
  isRealDate,
  MIN_BIRTH_DATE,
  patientFormSchema,
  type PatientFormInput,
  type PatientFormValues,
} from "@/lib/patient/schema";

interface PatientFormProps {
  defaultValues: PatientFormInput;
  submitLabel: string;
  onSubmit: (values: PatientFormValues) => Promise<void>;
  onCancel: () => void;
  /** Rendered above the buttons, e.g. a server error. */
  footer?: React.ReactNode;
}

export function PatientForm({ defaultValues, submitLabel, onSubmit, onCancel, footer }: PatientFormProps) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<PatientFormInput, unknown, PatientFormValues>({
    resolver: zodResolver(patientFormSchema),
    defaultValues,
    mode: "onTouched",
    reValidateMode: "onChange",
  });

  const birthDate = useWatch({ control, name: "birthDate" });
  const age = isRealDate(birthDate ?? "") ? formatAgeLong(birthDate) : null;

  const givenHint = "Separate multiple given names with a space";
  const birthHint = age ? `Age today: ${age}` : undefined;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="given" label="Given name(s)" required hint={givenHint} error={errors.given?.message}>
          <input
            id="given"
            autoComplete="off"
            autoFocus
            placeholder="e.g. Asha Maria"
            className={inputClass}
            aria-invalid={!!errors.given}
            aria-describedby={describedBy("given", givenHint, errors.given?.message)}
            {...register("given")}
          />
        </Field>
        <Field id="family" label="Family name" required error={errors.family?.message}>
          <input
            id="family"
            autoComplete="off"
            placeholder="e.g. Rao"
            className={inputClass}
            aria-invalid={!!errors.family}
            aria-describedby={describedBy("family", undefined, errors.family?.message)}
            {...register("family")}
          />
        </Field>
      </div>

      <fieldset
        className="flex flex-col gap-1.5"
        aria-invalid={!!errors.gender}
        aria-describedby={errors.gender ? "gender-error" : undefined}
      >
        <legend className="mb-1.5 text-sm font-medium">
          Gender<span className="ml-0.5 text-danger" aria-hidden>*</span>
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {GENDERS.map((gender) => (
            <label
              key={gender}
              className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-3 text-sm transition-colors hover:bg-surface-2 has-checked:border-accent has-checked:bg-accent-soft has-checked:font-medium has-checked:text-accent-text has-focus-visible:outline-2 has-focus-visible:outline-focus"
            >
              <input type="radio" value={gender} className="sr-only" {...register("gender")} />
              {GENDER_LABELS[gender]}
            </label>
          ))}
        </div>
        {errors.gender && (
          <p id="gender-error" role="alert" className="text-xs text-danger">
            {errors.gender.message}
          </p>
        )}
      </fieldset>

      <Field id="birthDate" label="Date of birth" required hint={birthHint} error={errors.birthDate?.message}>
        <input
          id="birthDate"
          type="date"
          min={MIN_BIRTH_DATE}
          max={todayIso()}
          className={`${inputClass} sm:max-w-56`}
          aria-invalid={!!errors.birthDate}
          aria-describedby={describedBy("birthDate", birthHint, errors.birthDate?.message)}
          {...register("birthDate")}
        />
      </Field>

      {footer}

      <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" loading={isSubmitting}>
          {isSubmitting ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
