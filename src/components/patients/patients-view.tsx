"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { patientKeys, prefetchPatientDetails } from "@/lib/clinical/queries";
import Link from "next/link";
import type { Bundle, Patient } from "fhir/r4";
import { ChevronLeft, ChevronRight, Loader2, Pencil, Plus, Search, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorAlert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { errorMessage, isAbortError } from "@/lib/fhir/client";
import { Segmented } from "@/components/ui/segmented";
import {
  AGE_BANDS,
  bundleLink,
  bundlePatients,
  GENDER_FILTERS,
  PAGE_SIZE,
  patientSearchPath,
  searchPatients,
  type AgeBand,
  type GenderFilter,
} from "@/lib/fhir/patients";
import { useUrlState } from "@/lib/use-url-state";
import {
  displayGender,
  displayName,
  formatAge,
  formatFhirDate,
  initials,
  medicalRecordNumber,
} from "@/lib/patient/format";
import { useSlowFlag } from "@/lib/use-slow-flag";
import { PatientFormDialog, type FormTarget } from "./patient-form-dialog";

const SEARCH_DEBOUNCE_MS = 300;

const GENDER_IDS = GENDER_FILTERS.map((g) => g.id);
const AGE_IDS = AGE_BANDS.map((b) => b.id);

interface PageState {
  /** The search + filters the page belongs to; a change starts again at page 1. */
  key: string;
  /** Paging link from the previous Bundle, or null for page 1. */
  url: string | null;
  index: number;
}

interface LoadResult {
  key: string;
  /** The search + filters this result answers (JSON of [query, gender, age]). */
  search: string;
  bundle?: Bundle<Patient>;
  error?: string;
}

export function PatientsView() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const toast = useToast();
  const queryClient = useQueryClient();

  const [input, setInput] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery.trim());
  const [gender, setGender] = useUrlState<GenderFilter>("gender", GENDER_IDS, "all");
  const [age, setAge] = useUrlState<AgeBand>("age", AGE_IDS, "any");
  const searchKey = JSON.stringify([query, gender, age]);
  const [page, setPage] = useState<PageState>({ key: searchKey, url: null, index: 0 });
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<LoadResult | null>(null);
  const [formTarget, setFormTarget] = useState<FormTarget | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Debounce typing into a search query.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input]);

  // Keep the search in the URL so refresh / back / sharing the link keeps it.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [query]);

  // "/" focuses search, as in most web apps.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.key !== "/" || event.metaKey || event.ctrlKey) return;
      if (target.closest("input, textarea, select, [contenteditable], dialog")) return;
      event.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onCurrentSearch = page.key === searchKey;
  const pageIndex = onCurrentSearch ? page.index : 0;
  const requestUrl = (onCurrentSearch ? page.url : null) ?? patientSearchPath(query, { gender, age });
  const requestKey = `${requestUrl}#${reloadKey}`;

  // Fetch the page. Aborting on change means a slow older response can't overwrite a newer one.
  useEffect(() => {
    const controller = new AbortController();
    searchPatients(requestUrl, controller.signal)
      .then((bundle) => setResult({ key: requestKey, search: searchKey, bundle }))
      .catch((error) => {
        if (!isAbortError(error)) setResult({ key: requestKey, search: searchKey, error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [requestUrl, requestKey, searchKey]);

  const loading = result?.key !== requestKey;
  const slow = useSlowFlag(loading, requestKey);
  const bundle = result?.bundle;
  const patients = bundlePatients(bundle);
  const error = !loading ? result?.error : undefined;
  const total = typeof bundle?.total === "number" ? bundle.total : null;

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const goTo = (relation: "next" | "previous") => {
    const url = bundleLink(bundle, relation);
    if (!url) return;
    setPage({ key: searchKey, url, index: Math.max(0, pageIndex + (relation === "next" ? 1 : -1)) });
  };

  const clearSearch = () => {
    setInput("");
    setQuery("");
    searchRef.current?.focus();
  };

  const filtersOn = gender !== "all" || age !== "any";
  const clearFilters = () => {
    setGender("all");
    setAge("any");
  };
  const clearAll = () => {
    clearFilters();
    clearSearch();
  };
  // Describe the search the shown results belong to, not the one still loading,
  // so the count and the words always match ("6 patients match Female").
  const [shownQuery, shownGender, shownAge] = result ? (JSON.parse(result.search) as [string, string, string]) : [query, gender, age];
  const matchParts = [
    shownQuery && `“${shownQuery}”`,
    shownGender !== "all" && GENDER_FILTERS.find((g) => g.id === shownGender)?.label,
    shownAge !== "any" && `age ${AGE_BANDS.find((b) => b.id === shownAge)?.label}`,
  ].filter(Boolean);

  const onSaved = (patient: Patient, mode: FormTarget["mode"]) => {
    setFormTarget(null);
    toast(`${displayName(patient)} ${mode === "create" ? "created" : "updated"}.`);
    setHighlightId(patient.id ?? null);
    setTimeout(() => setHighlightId(null), 3000);
    if (patient.id) void queryClient.invalidateQueries({ queryKey: patientKeys.patient(patient.id), exact: true });
    // A new patient appears at the top of page 1 (list is newest first).
    if (mode === "create") setPage({ key: searchKey, url: null, index: 0 });
    reload();
  };

  const start = pageIndex * PAGE_SIZE + 1;
  const end = pageIndex * PAGE_SIZE + patients.length;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Patients</h1>
          <p className="mt-1 text-sm text-muted" aria-live="polite">
            {error && total === null
              ? "Patient list unavailable"
              : total === null
              ? "Loading patients from the FHIR server…"
              : matchParts.length
                ? `${total} ${total === 1 ? "patient matches" : "patients match"} ${matchParts.join(" · ")}`
                : `${total} ${total === 1 ? "patient" : "patients"} on the FHIR server`}
          </p>
        </div>
        <Button onClick={() => setFormTarget({ mode: "create" })}>
          <Plus className="size-4" aria-hidden />
          New patient
        </Button>
      </div>

      <div className="relative">
        <label htmlFor="patient-search" className="sr-only">
          Search patients by name
        </label>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" aria-hidden />
        <input
          ref={searchRef}
          id="patient-search"
          type="search"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && input) {
              event.preventDefault();
              clearSearch();
            }
          }}
          placeholder="Search patients by name…"
          autoComplete="off"
          spellCheck={false}
          className="h-11 w-full rounded-xl border border-border-strong bg-surface pr-20 pl-10 text-sm shadow-card placeholder:text-subtle hover:border-subtle focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus/40 [&::-webkit-search-cancel-button]:hidden"
        />
        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
          {loading && result && <Loader2 className="size-4 animate-spin text-subtle" aria-label="Searching" />}
          {input ? (
            <button
              type="button"
              onClick={clearSearch}
              className="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-text"
              aria-label="Clear search"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : (
            <kbd className="hidden rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-subtle sm:inline">
              /
            </kbd>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5" role="group" aria-label="Filter patients">
        <FilterGroup label="Gender">
          <Segmented<GenderFilter>
            label="Filter by gender"
            value={gender}
            onChange={setGender}
            options={GENDER_FILTERS.map((g) => ({ value: g.id, label: g.label }))}
          />
        </FilterGroup>
        <FilterGroup label="Age">
          <Segmented<AgeBand>
            label="Filter by age"
            value={age}
            onChange={setAge}
            options={AGE_BANDS.map((b) => ({ value: b.id, label: b.label }))}
          />
        </FilterGroup>
        {filtersOn && (
          <button
            type="button"
            onClick={clearFilters}
            className="w-fit rounded-md px-1 text-sm text-muted underline-offset-2 hover:text-text hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {slow && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted"
        >
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
          The FHIR server is responding slowly. Still waiting for results…
        </p>
      )}

      {error ? (
        <ErrorAlert title="Could not load patients" message={error} onRetry={reload} />
      ) : !result || (loading && !bundle) ? (
        <TableSkeleton />
      ) : patients.length === 0 ? (
        <EmptyState
          query={query}
          filtered={filtersOn}
          onClear={clearAll}
          onCreate={() => setFormTarget({ mode: "create" })}
        />
      ) : (
        <div
          className={`relative overflow-hidden rounded-xl border border-border bg-surface shadow-card transition-opacity ${loading ? "opacity-60" : ""}`}
          aria-busy={loading}
        >
          {loading && (
            <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden" aria-hidden>
              <div className="progress-bar h-full w-2/5 bg-accent" />
            </div>
          )}
          <PatientTable
            patients={patients}
            highlightId={highlightId}
            onEdit={(patient) => setFormTarget({ mode: "edit", id: patient.id!, name: displayName(patient) })}
          />
          <nav
            className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm"
            aria-label="Pagination"
          >
            <span className="text-muted">
              {start}–{end}
              {total !== null && ` of ${total}`}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => goTo("previous")}
                disabled={loading || !bundleLink(bundle, "previous")}
              >
                <ChevronLeft className="size-4" aria-hidden />
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => goTo("next")}
                disabled={loading || !bundleLink(bundle, "next")}
              >
                Next
                <ChevronRight className="size-4" aria-hidden />
              </Button>
            </div>
          </nav>
        </div>
      )}

      <PatientFormDialog target={formTarget} onClose={() => setFormTarget(null)} onSaved={onSaved} />
    </div>
  );
}

interface PatientTableProps {
  patients: Patient[];
  highlightId: string | null;
  onEdit: (patient: Patient) => void;
}

/**
 * Whole row opens the patient (/patient/[id]); the name stays a real link for
 * keyboard and screen-reader users. Hovering or focusing a row for a moment
 * starts loading that patient's page, because its searches take 15-60 s.
 */
const PREFETCH_DWELL_MS = 500;
/**
 * The FHIR server works through requests roughly one at a time, so every prefetch
 * delays whatever comes after it (including this list). Cap it per list visit.
 */
const MAX_PREFETCHED_PATIENTS = 3;

function usePatientRowBehaviour() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefetched = useRef(new Set<string>());

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const intent = (patient: Patient) => {
    cancel();
    const id = patient.id!;
    if (prefetched.current.has(id) || prefetched.current.size >= MAX_PREFETCHED_PATIENTS) return;
    timer.current = setTimeout(() => {
      prefetched.current.add(id);
      prefetchPatientDetails(queryClient, id);
    }, PREFETCH_DWELL_MS);
  };
  useEffect(() => cancel, []);

  return {
    rowProps: (patient: Patient) => ({
      onClick: (event: React.MouseEvent) => {
        if ((event.target as HTMLElement).closest("a, button")) return;
        router.push(`/patient/${patient.id}`);
      },
      onPointerEnter: () => intent(patient),
      onPointerLeave: cancel,
      onFocus: () => intent(patient),
    }),
  };
}

function PatientTable({ patients, highlightId, onEdit }: PatientTableProps) {
  const { rowProps } = usePatientRowBehaviour();
  return (
    <>
      {/* Desktop / tablet: table */}
      <table className="hidden w-full text-left text-sm md:table">
        <thead className="border-b border-border bg-surface-2 text-xs font-medium tracking-wide text-muted uppercase">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">Patient</th>
            <th scope="col" className="px-4 py-3 font-medium">Gender</th>
            <th scope="col" className="px-4 py-3 font-medium">Date of birth</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {patients.map((patient) => {
            const name = displayName(patient);
            const mrn = medicalRecordNumber(patient);
            return (
              <tr
                key={patient.id}
                {...rowProps(patient)}
                className={`group cursor-pointer transition-colors hover:bg-surface-2 ${patient.id === highlightId ? "row-flash" : ""}`}
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar patient={patient} />
                    <div className="min-w-0">
                      <Link
                        href={`/patient/${patient.id}`}
                        className="font-medium text-text hover:text-accent-text hover:underline"
                      >
                        {name}
                      </Link>
                      {mrn && (
                        <p className="max-w-64 truncate font-mono text-xs text-subtle" title={`MRN ${mrn}`}>
                          MRN {mrn}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <GenderBadge gender={patient.gender} />
                </td>
                <td className="px-4 py-3">
                  <BirthDate value={patient.birthDate} />
                </td>
                <td className="px-4 py-3 text-right">
                  <Button variant="ghost" size="sm" onClick={() => onEdit(patient)} aria-label={`Edit ${name}`}>
                    <Pencil className="size-3.5" aria-hidden />
                    Edit
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Mobile: cards */}
      <ul className="divide-y divide-border md:hidden">
        {patients.map((patient) => {
          const name = displayName(patient);
          return (
            <li
              key={patient.id}
              {...rowProps(patient)}
              className={`flex cursor-pointer items-center gap-3 px-4 py-3 ${patient.id === highlightId ? "row-flash" : ""}`}
            >
              <Avatar patient={patient} />
              <div className="min-w-0 flex-1">
                <Link href={`/patient/${patient.id}`} className="block truncate font-medium hover:underline">
                  {name}
                </Link>
                <p className="text-xs text-muted">
                  {displayGender(patient.gender)} · {formatFhirDate(patient.birthDate) ?? "DOB not recorded"}
                  {formatAge(patient.birthDate) && ` (${formatAge(patient.birthDate)})`}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => onEdit(patient)} aria-label={`Edit ${name}`}>
                <Pencil className="size-3.5" aria-hidden />
                Edit
              </Button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Avatar({ patient }: { patient: Patient }) {
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-text"
      aria-hidden
    >
      {initials(patient)}
    </span>
  );
}

function GenderBadge({ gender }: { gender: string | undefined }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
        gender ? "bg-surface-2 text-text" : "text-subtle italic"
      }`}
    >
      {displayGender(gender)}
    </span>
  );
}

function BirthDate({ value }: { value: string | undefined }) {
  const formatted = formatFhirDate(value);
  if (!formatted) return <span className="text-subtle italic">Not recorded</span>;
  const age = formatAge(value);
  return (
    <span>
      <time dateTime={value}>{formatted}</time>
      {age && <span className="ml-2 text-muted">{age}</span>}
    </span>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 text-xs font-medium text-muted sm:w-auto">{label}</span>
      {children}
    </div>
  );
}

function EmptyState({
  query,
  filtered,
  onClear,
  onCreate,
}: {
  query: string;
  filtered: boolean;
  onClear: () => void;
  onCreate: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border-strong bg-surface px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-surface-2 text-muted">
        <UserRound className="size-6" aria-hidden />
      </span>
      {query || filtered ? (
        <>
          <p className="font-medium">{query ? `No patients match “${query}”` : "No patients match these filters"}</p>
          <p className="max-w-sm text-sm text-muted">
            {query
              ? "Name search matches the start of any given or family name. Try fewer letters or a different spelling."
              : "Try a different gender or age band."}
          </p>
          <Button variant="secondary" size="sm" onClick={onClear}>
            {query && filtered ? "Clear search and filters" : query ? "Clear search" : "Clear filters"}
          </Button>
        </>
      ) : (
        <>
          <p className="font-medium">No patients yet</p>
          <p className="text-sm text-muted">Create the first patient record on this FHIR server.</p>
          <Button size="sm" onClick={onCreate}>
            <Plus className="size-4" aria-hidden />
            New patient
          </Button>
        </>
      )}
    </div>
  );
}

export function TableSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-xl border border-border bg-surface shadow-card"
      aria-busy="true"
      aria-label="Loading patients"
    >
      <div className="h-10 border-b border-border bg-surface-2" />
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-0">
          <div className="skeleton size-9 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <div className="skeleton h-3.5 w-48" />
            <div className="skeleton h-3 w-32" />
          </div>
          <div className="skeleton hidden h-5 w-16 md:block" />
          <div className="skeleton hidden h-4 w-28 md:block" />
          <div className="skeleton h-8 w-16" />
        </div>
      ))}
    </div>
  );
}
