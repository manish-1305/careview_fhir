"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { ErrorAlert } from "@/components/ui/alert";
import { errorMessage } from "@/lib/fhir/client";

interface SectionCardProps {
  id: string;
  title: string;
  icon: ReactNode;
  count?: number;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}

export function SectionCard({ id, title, icon, count, subtitle, actions, children }: SectionCardProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-32 rounded-2xl border border-border bg-surface shadow-card"
    >
      <header className="flex flex-col gap-3 border-b border-border px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="flex items-center gap-2 text-base font-semibold tracking-tight">
            <span className="text-accent-text" aria-hidden>
              {icon}
            </span>
            {title}
            {typeof count === "number" && (
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted tabular">{count}</span>
            )}
          </h2>
          {subtitle && <div className="mt-0.5 text-xs text-muted">{subtitle}</div>}
        </div>
        {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** Loading / error / data switch for one section, with an honest progress line for this slow server. */
export function QueryContent<T>({
  query,
  label,
  skeleton,
  children,
}: {
  query: UseQueryResult<T>;
  label: string;
  skeleton: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <SlowLoading label={label}>{skeleton}</SlowLoading>;
  if (query.isError) {
    return (
      <ErrorAlert
        title={`Could not load ${label}`}
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <>{children(query.data)}</>;
}

function SlowLoading({ label, children }: { label: string; children: ReactNode }) {
  const seconds = useElapsedSeconds();
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <p role="status" className="flex items-center gap-2 text-sm text-muted">
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
        <span>
          Loading {label}…{" "}
          {seconds >= 4 && (
            <span className="text-subtle">
              <span className="tabular">{seconds}</span> s · this FHIR server often takes 20–60 s; results are cached
              afterwards.
            </span>
          )}
        </span>
      </p>
      {children}
    </div>
  );
}

function useElapsedSeconds(): number {
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(started);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.floor((now - started) / 1000);
}

/** "Updated just now" / "Data from 12 min ago" (when served from the server cache). */
export function Freshness({ fetchedAt }: { fetchedAt: number | undefined }) {
  const [now] = useState(() => Date.now());
  if (!fetchedAt) return null;
  const minutes = Math.round((now - fetchedAt) / 60_000);
  if (minutes < 1) return <span>Updated just now</span>;
  if (minutes < 60) return <span>Data from {minutes} min ago (cached)</span>;
  return <span>Data from {Math.round(minutes / 60)} h ago (cached)</span>;
}

export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-9" />
      ))}
    </div>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border-strong px-4 py-8 text-center text-sm text-muted">
      {children}
    </p>
  );
}
