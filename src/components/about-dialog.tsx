"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { AUTHOR, CHALLENGE_URL, REPO_URL } from "@/lib/site";

/** Header button that opens a short "what is this app" dialog. */
export function AboutButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text"
        aria-haspopup="dialog"
      >
        <Info className="size-4" aria-hidden />
        About
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="About CareView"
        description="Pre-visit patient review for family doctors, built on FHIR R4."
      >
        <div className="flex flex-col gap-4 text-sm leading-relaxed">
          <p>
            <span className="font-medium">Who it&apos;s for:</span> a family doctor about to see a patient with
            long-term conditions, with a few minutes to catch up on their record.
          </p>
          <p>
            <span className="font-medium">The problem:</span> what is out of range, what has changed since the last
            check-up and what the patient takes are usually spread across separate screens.
          </p>
          <p>
            <span className="font-medium">What CareView does:</span> every patient opens with a{" "}
            <span className="font-medium">Before this visit</span> summary of exactly that, linked to the full vital
            signs, lab results, conditions, medications and timeline below. Patients can be found by name, gender and
            age, created and edited.
          </p>

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t border-border pt-4 text-sm">
            <dt className="text-muted">Built by</dt>
            <dd className="font-medium">{AUTHOR}</dd>
            <dt className="text-muted">For</dt>
            <dd>
              <a
                href={CHALLENGE_URL}
                target="_blank"
                rel="noreferrer"
                className="text-accent underline-offset-2 hover:underline"
              >
                Medblocks FHIR App Challenge
              </a>
            </dd>
            <dt className="text-muted">Built with</dt>
            <dd>Next.js, React, TypeScript, Tailwind CSS, TanStack Query, Recharts</dd>
            <dt className="text-muted">Source</dt>
            <dd>
              <a href={REPO_URL} target="_blank" rel="noreferrer" className="text-accent underline-offset-2 hover:underline">
                github.com/manish-1305/careview_fhir
              </a>
            </dd>
          </dl>
        </div>
      </Dialog>
    </>
  );
}
