"use client";

import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { UnitSystem } from "@/lib/clinical/units";

const STORAGE_KEY = "careview:units";
const listeners = new Set<() => void>();
/** Last choice made in this tab; also covers browsers where storage is blocked. */
let chosen: UnitSystem | null = null;

function read(): UnitSystem {
  if (chosen) return chosen;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "us" ? "us" : "metric";
  } catch {
    return "metric";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const UnitsContext = createContext<{ system: UnitSystem; setSystem: (s: UnitSystem) => void }>({
  system: "metric",
  setSystem: () => {},
});

/** Metric ⇄ US units, remembered per browser (a viewing preference, not clinical data). */
export function UnitsProvider({ children }: { children: ReactNode }) {
  const system = useSyncExternalStore(subscribe, read, () => "metric" as UnitSystem);
  const setSystem = useCallback((next: UnitSystem) => {
    chosen = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage blocked: the choice still applies for this tab.
    }
    listeners.forEach((listener) => listener());
  }, []);
  return <UnitsContext.Provider value={{ system, setSystem }}>{children}</UnitsContext.Provider>;
}

export function useUnits() {
  return useContext(UnitsContext);
}
