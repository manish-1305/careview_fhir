import type { Bundle, BundleEntry, FhirResource } from "fhir/r4";
import { fhirFetch } from "./client";

export interface SearchAllResult {
  entries: BundleEntry<FhirResource>[];
  /** When the server produced this data (ms since epoch): older than "now" when served from the proxy cache. */
  fetchedAt: number;
}

const MAX_PAGES = 20;

/** Runs a search and follows Bundle `next` links until every page is collected. */
export async function searchAll(path: string, signal?: AbortSignal): Promise<SearchAllResult> {
  const entries: BundleEntry<FhirResource>[] = [];
  let next: string | null = path;
  let fetchedAt = Date.now();

  for (let page = 0; next && page < MAX_PAGES; page++) {
    const response: Awaited<ReturnType<typeof fhirFetch<Bundle<FhirResource>>>> = await fhirFetch<Bundle<FhirResource>>(
      next,
      { signal },
    );
    if (page === 0) {
      const age = Number(response.headers.get("x-fhir-cache-age"));
      if (Number.isFinite(age) && age > 0) fetchedAt = Date.now() - age * 1000;
    }
    entries.push(...(response.data.entry ?? []));
    next = response.data.link?.find((link) => link.relation === "next")?.url ?? null;
  }
  return { entries, fetchedAt };
}

export function resourcesOf<T extends FhirResource>(
  entries: BundleEntry<FhirResource>[],
  type: T["resourceType"],
): T[] {
  return entries
    .map((entry) => entry.resource)
    .filter((resource): resource is T => resource?.resourceType === type);
}
