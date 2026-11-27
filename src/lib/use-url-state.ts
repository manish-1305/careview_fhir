"use client";

import { useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * A view setting mirrored into the URL (?key=value) so reload / back / a shared
 * link keeps it. The default value is left out of the URL to keep it clean.
 */
export function useUrlState<T extends string>(key: string, allowed: readonly T[], fallback: T): [T, (v: T) => void] {
  const params = useSearchParams();
  const fromUrl = params.get(key);
  const [value, setValue] = useState<T>(
    fromUrl && (allowed as readonly string[]).includes(fromUrl) ? (fromUrl as T) : fallback,
  );

  const update = useCallback(
    (next: T) => {
      setValue(next);
      const url = new URL(window.location.href);
      if (next === fallback) url.searchParams.delete(key);
      else url.searchParams.set(key, next);
      window.history.replaceState(null, "", url);
    },
    [key, fallback],
  );

  return [value, update];
}
