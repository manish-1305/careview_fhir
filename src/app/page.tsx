import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ClipboardList,
  FlaskConical,
  GanttChart,
  HeartPulse,
  Lock,
  Pill,
  Search,
  ServerCog,
  ShieldCheck,
  Stethoscope,
  UserPen,
  Zap,
} from "lucide-react";
import { DEMO_PATIENT_ID } from "@/lib/site";
import briefDark from "@/assets/landing/brief-dark.png";
import briefLight from "@/assets/landing/brief-light.png";
import labsDark from "@/assets/landing/labs-dark.png";
import labsLight from "@/assets/landing/labs-light.png";
import vitalsDark from "@/assets/landing/vitals-dark.png";
import vitalsLight from "@/assets/landing/vitals-light.png";

export const metadata: Metadata = {
  title: "CareView · Pre-visit patient review for family doctors",
};

const FEATURES = [
  {
    icon: ClipboardList,
    title: "Before this visit",
    text: "Every patient opens with one card: what needs attention, what changed since the last check-up, and what is ongoing. Each line links to its evidence.",
  },
  {
    icon: Search,
    title: "Find patients fast",
    text: "Search by name, filter by gender and age band, and page through results. The FHIR server does the filtering, and the search stays in the URL.",
  },
  {
    icon: UserPen,
    title: "Create and edit patients",
    text: "Inline validation on every field. Edits keep everything else in the record, and two people can't silently overwrite each other.",
  },
  {
    icon: HeartPulse,
    title: "Vital signs",
    text: "Latest values, one chart per vital on a shared time axis, a visit-by-visit table, typical ranges and flags, in metric or US units.",
  },
  {
    icon: FlaskConical,
    title: "Lab results",
    text: "Grouped into panels, with the change since last time, a trend line, the typical adult range and the full history of every test.",
  },
  {
    icon: Stethoscope,
    title: "Conditions",
    text: "Onset, status and type for every problem, filtered to active or all.",
  },
  {
    icon: Pill,
    title: "Medications",
    text: "Current or all, with dosage and reason. Repeat prescriptions are grouped into one row with their order history.",
  },
  {
    icon: GanttChart,
    title: "Clinical timeline",
    text: "Problems, medications and visits on one time axis: the patient's story at a glance.",
  },
];

const FHIR_POINTS = [
  {
    icon: ServerCog,
    title: "Live FHIR R4, no mock data",
    text: "Patient, Observation, Condition, MedicationRequest and Medication, read and written on a HAPI FHIR server.",
  },
  {
    icon: Zap,
    title: "Lean, fast calls",
    text: "The server filters, sorts and pages; the list asks only for the fields it shows; each call returns in about 0.3 s.",
  },
  {
    icon: Lock,
    title: "Token stays on the server",
    text: "Every request goes through the app's own proxy, which adds the credentials. The browser never sees them.",
  },
  {
    icon: ShieldCheck,
    title: "Tested against the real server",
    text: "75 unit tests and 10 end-to-end browser tests, run against the live FHIR server.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex flex-col gap-20 pb-6 sm:gap-24">
      {/* Hero */}
      <section className="flex flex-col gap-8 pt-2 sm:pt-6">
        <div className="flex max-w-3xl flex-col gap-5">
          <span className="w-fit rounded-full border border-border-strong bg-surface px-3 py-1 text-xs font-medium text-muted">
            Built on FHIR R4 · Medblocks FHIR App Challenge
          </span>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Know what needs attention before the patient walks in.
          </h1>
          <p className="text-lg leading-relaxed text-muted">
            CareView is a pre-visit review for family doctors. It reads the patient&apos;s record live from a FHIR server
            and opens with one card: what is out of range, what has changed since the last check-up, and what is
            ongoing.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/patients"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-on-accent shadow-card transition-colors hover:bg-accent-hover"
            >
              Open the app
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link
              href={`/patient/${DEMO_PATIENT_ID}`}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-border-strong bg-surface px-5 text-sm font-medium shadow-card transition-colors hover:bg-surface-2"
            >
              See an example patient
            </Link>
          </div>
          <p className="text-xs text-subtle">All patients are synthetic (Synthea). No real health data.</p>
        </div>

        <Screenshot
          light={briefLight}
          dark={briefDark}
          alt="The Before this visit card for a synthetic patient: six items needing attention, such as creatinine 3.13 mg/dL flagged very high; six changes since the previous check-up; and her active problems and current medications."
          preload
        />
      </section>

      {/* Problem → solution */}
      <section aria-labelledby="why-title" className="flex flex-col gap-6">
        <SectionHeading id="why-title" eyebrow="Why it exists" title="A few minutes to catch up on a whole record" />
        <div className="grid gap-4 md:grid-cols-3">
          <Card title="Who it's for">
            A family doctor about to see a patient with long-term conditions, with a few minutes before the appointment.
          </Card>
          <Card title="The problem">
            &ldquo;What is out of range? What changed since the last check-up? What are they on?&rdquo; The answers are
            usually spread across separate screens for vitals, labs, problems and prescriptions.
          </Card>
          <Card title="What CareView does" accent>
            Answers all three on one card at the top of the patient page, with the full charts, results and history
            one click below.
          </Card>
        </div>
      </section>

      {/* Features */}
      <section aria-labelledby="features-title" className="flex flex-col gap-6">
        <SectionHeading id="features-title" eyebrow="Features" title="Everything on one page, in the order a doctor needs it" />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-5 shadow-card">
              <span className="grid size-9 place-items-center rounded-lg bg-accent-soft text-accent-text" aria-hidden>
                <Icon className="size-4" />
              </span>
              <h3 className="font-semibold tracking-tight">{title}</h3>
              <p className="text-sm leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Screens */}
      <section aria-labelledby="screens-title" className="flex flex-col gap-6">
        <SectionHeading id="screens-title" eyebrow="Inside the patient page" title="The evidence behind every flag" />
        <div className="grid gap-6 lg:grid-cols-2">
          <figure className="flex flex-col gap-3">
            <Screenshot
              light={vitalsLight}
              dark={vitalsDark}
              sizes="(min-width: 1024px) 540px, 100vw"
              cropped
              alt="Vital signs: latest-value tiles with flags, and blood pressure and heart rate charts on a shared time axis with the typical range shaded."
            />
            <figcaption className="text-sm text-muted">
              <span className="font-medium text-text">Vital signs.</span> Latest values with flags, and every vital charted
              on the same time axis.
            </figcaption>
          </figure>
          <figure className="flex flex-col gap-3">
            <Screenshot
              light={labsLight}
              dark={labsDark}
              sizes="(min-width: 1024px) 540px, 100vw"
              cropped
              alt="Lab results grouped by panel, with trend lines and typical ranges; the LDL cholesterol history is expanded, showing 260 mg/dL in 2023 falling to 83 in 2025."
            />
            <figcaption className="text-sm text-muted">
              <span className="font-medium text-text">Lab results.</span> Trends and typical ranges for every test, and the
              full history one click away.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* FHIR */}
      <section aria-labelledby="fhir-title" className="flex flex-col gap-6">
        <SectionHeading id="fhir-title" eyebrow="Under the hood" title="Built on standard FHIR R4" />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FHIR_POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex flex-col gap-2">
              <span className="flex items-center gap-2 font-semibold tracking-tight">
                <Icon className="size-4 text-accent-text" aria-hidden />
                {title}
              </span>
              <p className="text-sm leading-relaxed text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Closing call to action */}
      <section className="flex flex-col items-start gap-4 rounded-2xl border border-border bg-surface p-6 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Try it with a real FHIR record</h2>
          <p className="mt-1 text-sm text-muted">Open the patient list, or go straight to the example patient.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/patients"
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-on-accent shadow-card transition-colors hover:bg-accent-hover"
          >
            Open the app
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <Link
            href={`/patient/${DEMO_PATIENT_ID}`}
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-border-strong bg-surface px-5 text-sm font-medium transition-colors hover:bg-surface-2"
          >
            See an example patient
          </Link>
        </div>
      </section>
    </div>
  );
}

function SectionHeading({ id, eyebrow, title }: { id: string; eyebrow: string; title: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold tracking-wide text-accent-text uppercase">{eyebrow}</span>
      <h2 id={id} className="text-2xl font-semibold tracking-tight sm:text-3xl">
        {title}
      </h2>
    </div>
  );
}

function Card({ title, accent = false, children }: { title: string; accent?: boolean; children: React.ReactNode }) {
  return (
    <div
      className={`flex flex-col gap-2 rounded-2xl border p-5 shadow-card ${
        accent ? "border-accent/40 bg-accent-soft" : "border-border bg-surface"
      }`}
    >
      <h3 className="font-semibold tracking-tight">{title}</h3>
      <p className="text-sm leading-relaxed text-muted">{children}</p>
    </div>
  );
}

/** A screenshot of the real app in the viewer's colour scheme. Only one is displayed, so only one is read out. */
function Screenshot({
  light,
  dark,
  alt,
  preload = false,
  sizes = "(min-width: 1152px) 1104px, 100vw",
  cropped = false,
}: {
  light: StaticImageData;
  dark: StaticImageData;
  alt: string;
  /** Load the light version eagerly (above the fold). The dark one loads when shown. */
  preload?: boolean;
  sizes?: string;
  /** Show the top of the image at a fixed shape, so side-by-side screenshots line up. */
  cropped?: boolean;
}) {
  const fit = cropped ? "h-full w-full object-cover object-top" : "h-auto w-full";
  return (
    <div
      className={`overflow-hidden rounded-2xl border border-border bg-surface shadow-dialog ${cropped ? "aspect-[1656/960]" : ""}`}
    >
      <Image src={light} alt={alt} sizes={sizes} preload={preload} className={`${fit} dark:hidden`} />
      <Image src={dark} alt={alt} sizes={sizes} className={`hidden ${fit} dark:block`} />
    </div>
  );
}
