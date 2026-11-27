import type { FhirConfig } from "./config";
import { buildUpstreamUrl, operationOutcome, rewriteBundleUrls, toProxyUrl } from "./proxy-utils";

/** A fully-read upstream response, plain data so it can be stored in a cache. */
export interface UpstreamResult {
  status: number;
  body: string | null;
  headers: Record<string, string>;
}

const RESPONSE_HEADERS_TO_FORWARD = ["etag", "last-modified"];
const URL_RESPONSE_HEADERS = ["location", "content-location"];

// The challenge server takes 12-65 s for searches (a child with 82 vital readings
// took 63 s), so allow generous headroom before giving up with a 504.
// Keep below the route's maxDuration (120 s).
export const UPSTREAM_TIMEOUT_MS = 110_000;

export interface UpstreamRequest {
  method: string;
  segments: string[];
  search: string;
  headers: Headers;
  body?: string;
  signal: AbortSignal;
}

function json(status: number, body: unknown): UpstreamResult {
  return { status, body: JSON.stringify(body), headers: { "content-type": "application/fhir+json" } };
}

/**
 * Calls the FHIR server with the bearer token and returns the response as plain
 * data, with absolute upstream URLs (paging links, Location) rewritten to the proxy.
 * Throws only when the caller's own signal aborts (the browser went away).
 */
export async function fetchUpstream(
  config: Extract<FhirConfig, { ok: true }>,
  request: UpstreamRequest,
  callerSignal?: AbortSignal,
): Promise<UpstreamResult> {
  const url = buildUpstreamUrl(config.baseUrl, request.segments, request.search);
  const headers = new Headers(request.headers);
  headers.set("accept", "application/fhir+json");
  headers.set("authorization", `Bearer ${config.token}`);
  if (request.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/fhir+json");
  }

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: request.method,
      headers,
      body: request.body,
      cache: "no-store",
      signal: request.signal,
    });
  } catch (error) {
    if (callerSignal?.aborted) throw error;
    if (error instanceof Error && error.name === "TimeoutError") {
      return json(504, operationOutcome("timeout", "The FHIR server took too long to respond."));
    }
    return json(502, operationOutcome("transient", "Could not reach the FHIR server."));
  }

  const outHeaders: Record<string, string> = {};
  for (const name of RESPONSE_HEADERS_TO_FORWARD) {
    const value = upstream.headers.get(name);
    if (value) outHeaders[name] = value;
  }
  for (const name of URL_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) outHeaders[name] = toProxyUrl(value, config.baseUrl);
  }
  const contentType = upstream.headers.get("content-type") ?? "application/fhir+json";
  outHeaders["content-type"] = contentType;

  if (upstream.status === 204 || request.method === "HEAD") {
    return { status: upstream.status, body: null, headers: outHeaders };
  }

  let text = await upstream.text();
  if (contentType.includes("json") && text.includes('"Bundle"')) {
    try {
      const parsed = JSON.parse(text);
      if (parsed?.resourceType === "Bundle") text = JSON.stringify(rewriteBundleUrls(parsed, config.baseUrl));
    } catch {
      // Not valid JSON: pass it through unchanged.
    }
  }
  return { status: upstream.status, body: text, headers: outHeaders };
}
