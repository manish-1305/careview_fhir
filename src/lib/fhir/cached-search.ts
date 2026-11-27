import { cacheLife, cacheTag } from "next/cache";
import { getFhirConfig } from "./config";
import { operationOutcome } from "./proxy-utils";
import { fetchUpstream, UPSTREAM_TIMEOUT_MS, type UpstreamResult } from "./upstream";

/**
 * Read-only clinical searches that are safe to cache: the app never writes these
 * resources, and the challenge server takes 15-60 s to answer them.
 * Patient is deliberately absent: it is edited in the app and always read live.
 */
const CACHEABLE_TYPES = new Set(["Observation", "Condition", "MedicationRequest", "Medication", "Encounter"]);

export function isCacheableSearch(method: string, segments: string[]): boolean {
  return method === "GET" && segments.length === 1 && CACHEABLE_TYPES.has(segments[0]);
}

/** One tag per exact search, so "refresh" can invalidate just that entry. Tags are capped at 256 chars. */
export function searchCacheTag(segments: string[], search: string): string {
  return `fhir:${segments.join("/")}${search}`.slice(0, 256);
}

export interface CachedSearchResult extends UpstreamResult {
  /** When the upstream response was fetched (ms since epoch). */
  fetchedAt: number;
}

/**
 * Shared server-side cache in front of slow FHIR searches ('use cache: remote':
 * shared across serverless instances on the hosting platform, in-memory locally).
 *
 * Successful responses: served fresh for 15 min, then stale-while-revalidate
 * (instant answer, refreshed in the background), dropped after 12 h.
 * Errors: kept for ~2 s only, so a transient failure isn't replayed.
 */
export async function cachedSearch(segments: string[], search: string): Promise<CachedSearchResult> {
  "use cache: remote";
  cacheTag("fhir-clinical", searchCacheTag(segments, search));

  const config = getFhirConfig();
  if (!config.ok) {
    cacheLife({ stale: 0, revalidate: 1, expire: 2 });
    return {
      status: 500,
      body: JSON.stringify(operationOutcome("exception", config.message)),
      headers: { "content-type": "application/fhir+json" },
      fetchedAt: Date.now(),
    };
  }

  const result = await fetchUpstream(config, {
    method: "GET",
    segments,
    search,
    headers: new Headers(),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (result.status === 200) {
    cacheLife({ stale: 300, revalidate: 900, expire: 43_200 });
  } else {
    cacheLife({ stale: 0, revalidate: 1, expire: 2 });
  }
  return { ...result, fetchedAt: Date.now() };
}
