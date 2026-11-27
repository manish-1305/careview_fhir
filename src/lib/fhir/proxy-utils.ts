import type { Bundle, OperationOutcome } from "fhir/r4";

/** Path the browser uses to reach the proxy. */
export const PROXY_BASE = "/api/fhir";

/**
 * FHIR path segments are resource types, ids ([A-Za-z0-9\-.]{1,64}),
 * operations ($everything) and _history. Anything else is rejected so the
 * proxy can only ever reach paths under the configured base URL.
 */
const SAFE_SEGMENT = /^[A-Za-z0-9\-._$]{1,128}$/;

export function isSafeSegment(segment: string): boolean {
  return SAFE_SEGMENT.test(segment) && segment !== "." && segment !== "..";
}

/** Base URL + path segments + the original query string, passed through untouched. */
export function buildUpstreamUrl(baseUrl: string, segments: string[], search: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  const path = segments.length > 0 ? `/${segments.join("/")}` : "";
  return `${base}${path}${search}`;
}

const stripScheme = (url: string) => url.replace(/^https?:\/\//i, "");

/**
 * The FHIR server builds absolute URLs (paging links, Location headers) from its
 * own base, sometimes with a different scheme (http vs https). Rewrite any URL
 * under that base to go through the proxy instead, so the browser never talks
 * to the upstream server or sees its address.
 */
export function toProxyUrl(url: string, baseUrl: string, proxyBase = PROXY_BASE): string {
  const base = stripScheme(baseUrl.replace(/\/+$/, ""));
  const target = stripScheme(url);
  if (!target.toLowerCase().startsWith(base.toLowerCase())) return url;
  const rest = target.slice(base.length);
  if (rest !== "" && !rest.startsWith("/") && !rest.startsWith("?")) return url;
  return `${proxyBase}${rest}`;
}

/** Rewrites Bundle.link[].url and entry[].fullUrl to proxy URLs. Returns a new object. */
export function rewriteBundleUrls<T extends Bundle>(bundle: T, baseUrl: string): T {
  return {
    ...bundle,
    link: bundle.link?.map((l) => ({ ...l, url: toProxyUrl(l.url, baseUrl) })),
    entry: bundle.entry?.map((e) =>
      e.fullUrl ? { ...e, fullUrl: toProxyUrl(e.fullUrl, baseUrl) } : e,
    ),
  };
}

export function operationOutcome(
  code: NonNullable<OperationOutcome["issue"][number]["code"]>,
  diagnostics: string,
): OperationOutcome {
  return {
    resourceType: "OperationOutcome",
    issue: [{ severity: "error", code, diagnostics }],
  };
}
