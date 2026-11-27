import { AlertOctagon, AlertTriangle } from "lucide-react";
import type { VitalFlag } from "@/lib/clinical/vitals";

const COLOR: Record<VitalFlag["level"], string> = {
  warning: "text-status-warning",
  serious: "text-status-serious",
  critical: "text-status-critical",
};

/** Status is never color alone: icon + word, with the color only on the icon. */
export function FlagChip({ flag, size = "sm" }: { flag: VitalFlag; size?: "sm" | "xs" }) {
  const Icon = flag.level === "critical" ? AlertOctagon : AlertTriangle;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-surface-2 font-medium text-text ${
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-1.5 py-px text-[11px]"
      }`}
    >
      <Icon className={`size-3.5 shrink-0 ${COLOR[flag.level]}`} aria-hidden />
      {flag.label}
    </span>
  );
}

export function FlagIcon({ flag }: { flag: VitalFlag }) {
  const Icon = flag.level === "critical" ? AlertOctagon : AlertTriangle;
  return (
    <span title={flag.label} className="inline-flex">
      <Icon className={`size-3.5 ${COLOR[flag.level]}`} aria-hidden />
      <span className="sr-only">({flag.label})</span>
    </span>
  );
}
