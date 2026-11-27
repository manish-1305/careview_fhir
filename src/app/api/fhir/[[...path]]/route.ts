import type { NextRequest } from "next/server";
import { getFhirConfig } from "@/lib/fhir/config";
import { cachedSearch, isCacheableSearch } from "@/lib/fhir/cached-search";
import { isSafeSegment, operationOutcome } from "@/lib/fhir/proxy-utils";
import { fetchUpstream, UPSTREAM_TIMEOUT_MS, type UpstreamResult } from "@/lib/fhir/upstream";

/**
 * FHIR proxy: /api/fhir/<anything>?<params>  →  FHIR_BASE_URL/<anything>?<params>
 *
 * - Adds `Authorization: Bearer <token>` server-side (the token never reaches the browser).
 * - Passes every search parameter through untouched.
 * - Returns the upstream status and body as-is, so FHIR OperationOutcome errors reach the UI.
 * - Rewrites absolute upstream URLs (Bundle paging links, Location) to /api/fhir/...
 * - Caches read-only clinical searches (Observation, Condition, MedicationRequest...)
 *   because the challenge server takes 15-60 s per search. Patient is never cached.
 *   Entries are refreshed in the background after 15 min (stale-while-revalidate).
 *   Send `x-fhir-cache: bypass` to skip the cache and read the server directly.
 */

const REQUEST_HEADERS_TO_FORWARD = [
  "content-type",
  "if-match",
  "if-none-match",
  "if-none-exist",
  "if-modified-since",
  "prefer",
];

/** Let the hosting platform run this function long enough for slow searches (seconds). */
export const maxDuration = 120;

function toResponse(result: UpstreamResult, extraHeaders: Record<string, string> = {}): Response {
  return new Response(result.body, {
    status: result.status,
    headers: { ...result.headers, "cache-control": "no-store", ...extraHeaders },
  });
}

async function proxy(request: NextRequest, ctx: RouteContext<"/api/fhir/[[...path]]">): Promise<Response> {
  const started = Date.now();
  const { path = [] } = await ctx.params;
  // Log the path only: query strings can contain patient names (PHI).
  const log = (status: number, note = "") =>
    console.info(
      `[fhir-proxy] ${request.method} /${path.join("/")} → ${status} (${Date.now() - started}ms)${note ? ` ${note}` : ""}`,
    );

  const config = getFhirConfig();
  if (!config.ok) {
    log(500);
    return toResponse({
      status: 500,
      body: JSON.stringify(operationOutcome("exception", config.message)),
      headers: { "content-type": "application/fhir+json" },
    });
  }

  if (!path.every(isSafeSegment)) {
    log(400);
    return toResponse({
      status: 400,
      body: JSON.stringify(operationOutcome("invalid", "Invalid FHIR resource path.")),
      headers: { "content-type": "application/fhir+json" },
    });
  }

  const search = request.nextUrl.search;

  // A dedicated header: browsers add `Cache-Control: no-cache` to any fetch made with
  // `cache: "no-store"`, so that header can't be used to mean "skip the server cache".
  const bypassCache = request.headers.get("x-fhir-cache") === "bypass";
  if (isCacheableSearch(request.method, path) && !bypassCache) {
    const result = await cachedSearch(path, search);
    const ageSeconds = Math.max(0, Math.round((Date.now() - result.fetchedAt) / 1000));
    log(result.status, `cache-age=${ageSeconds}s`);
    return toResponse(result, { "x-fhir-cache-age": String(ageSeconds) });
  }

  const headers = new Headers();
  for (const name of REQUEST_HEADERS_TO_FORWARD) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const hasBody = !["GET", "HEAD", "DELETE"].includes(request.method);

  try {
    const result = await fetchUpstream(
      config,
      {
        method: request.method,
        segments: path,
        search,
        headers,
        body: hasBody ? await request.text() : undefined,
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)]),
      },
      request.signal,
    );
    log(result.status);
    return toResponse(result);
  } catch {
    // The browser cancelled (e.g. the user kept typing in search). Nobody reads this response.
    return new Response(null, { status: 499 });
  }
}

export {
  proxy as GET,
  proxy as POST,
  proxy as PUT,
  proxy as PATCH,
  proxy as DELETE,
  proxy as HEAD,
};
