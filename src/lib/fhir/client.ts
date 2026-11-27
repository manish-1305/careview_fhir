import type { OperationOutcome } from "fhir/r4";
import { PROXY_BASE } from "./proxy-utils";

/** An error from a FHIR request, with a message written for the clinician using the app. */
export class FhirRequestError extends Error {
  constructor(
    message: string,
    /** HTTP status; 0 when the server could not be reached at all. */
    readonly status: number,
    /** Raw messages from the server's OperationOutcome, if any. */
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = "FhirRequestError";
  }
}

/** Pulls human-readable messages out of an OperationOutcome, dropping HAPI's "HAPI-1234:" codes. */
export function outcomeMessages(body: unknown): string[] {
  const outcome = body as OperationOutcome | undefined;
  if (outcome?.resourceType !== "OperationOutcome" || !Array.isArray(outcome.issue)) return [];
  return outcome.issue
    .map((issue) => issue.diagnostics ?? issue.details?.text ?? issue.code ?? "")
    .map((message) => message.replace(/^HAPI-\d+:\s*/, "").trim())
    .filter(Boolean);
}

export function describeError(status: number, body: unknown): string {
  const details = outcomeMessages(body);
  const detail = details.length > 0 ? details.join(" ") : "";
  switch (status) {
    case 400:
    case 422:
      return detail
        ? `The FHIR server rejected the data: ${detail}`
        : "The FHIR server rejected the data. Check the fields and try again.";
    case 401:
    case 403:
      return "The FHIR server rejected the app's credentials. Check the token in the server environment settings.";
    case 404:
      return "That record was not found on the FHIR server. It may have been deleted.";
    case 409:
    case 412:
      return "This patient was changed by someone else after you opened it. Close the form, reopen it to load the latest version, and try again.";
    case 504:
      return "The FHIR server took too long to respond. Try again in a moment.";
    default:
      if (status >= 500) {
        return detail
          ? `The FHIR server had a problem (${status}): ${detail}`
          : `The FHIR server had a problem (${status}). Try again in a moment.`;
      }
      return detail || `Request failed with status ${status}.`;
  }
}

export interface FhirResponse<T> {
  data: T;
  status: number;
  etag: string | null;
  headers: Headers;
}

/**
 * fetch() against the backend proxy. Accepts a relative FHIR path ("Patient?name=x")
 * or a proxy URL returned by the server in a paging link ("/api/fhir/Patient?...").
 */
export async function fhirFetch<T>(pathOrUrl: string, init: RequestInit = {}): Promise<FhirResponse<T>> {
  let url: string;
  if (pathOrUrl.startsWith("/")) {
    if (!pathOrUrl.startsWith(`${PROXY_BASE}/`) && !pathOrUrl.startsWith(`${PROXY_BASE}?`)) {
      throw new FhirRequestError("Refusing to follow a link outside the FHIR proxy.", 0);
    }
    url = pathOrUrl;
  } else {
    url = `${PROXY_BASE}/${pathOrUrl}`;
  }

  const headers = new Headers(init.headers);
  headers.set("accept", "application/fhir+json");
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/fhir+json");

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers, cache: "no-store" });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new FhirRequestError("Could not reach the server. Check your connection and try again.", 0);
  }

  const text = await response.text();
  let body: unknown = undefined;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
  }

  if (!response.ok) {
    throw new FhirRequestError(describeError(response.status, body), response.status, outcomeMessages(body));
  }

  return { data: body as T, status: response.status, etag: response.headers.get("etag"), headers: response.headers };
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function errorMessage(error: unknown): string {
  if (error instanceof FhirRequestError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}
