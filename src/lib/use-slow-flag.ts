"use client";

import { useEffect, useState } from "react";

/**
 * True once the request identified by `key` has been loading for `afterMs`.
 * Used to tell the user a slow server is still working, not stuck.
 */
export function useSlowFlag(loading: boolean, key: string, afterMs = 4000): boolean {
  const [slowKey, setSlowKey] = useState<string | null>(null);

  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setSlowKey(key), afterMs);
    return () => clearTimeout(timer);
  }, [loading, key, afterMs]);

  return loading && slowKey === key;
}
