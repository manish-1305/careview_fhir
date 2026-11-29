import type { Bundle } from "fhir/r4";
import { describe, expect, it } from "vitest";
import { describeError, outcomeMessages } from "./client";
import { getFhirConfig } from "./config";
import { patientSearchPath } from "./patients";
import { buildUpstreamUrl, isSafeSegment, rewriteBundleUrls, toProxyUrl } from "./proxy-utils";

const BASE = "https://fhir.example.com/fhir/TENANT";

describe("proxy helpers", () => {
  it("builds the upstream URL and keeps the query string untouched", () => {
    expect(buildUpstreamUrl(`${BASE}/`, ["Patient"], "?name=jo&_count=20")).toBe(`${BASE}/Patient?name=jo&_count=20`);
    expect(buildUpstreamUrl(BASE, [], "?_getpages=abc")).toBe(`${BASE}?_getpages=abc`);
  });

  it("allows FHIR path segments and blocks traversal", () => {
    for (const ok of ["Patient", "abc-123.x", "$everything", "_history"]) expect(isSafeSegment(ok)).toBe(true);
    for (const bad of ["..", ".", "a/b", "a?b", "", "%2e%2e"]) expect(isSafeSegment(bad)).toBe(false);
  });

  it("rewrites upstream URLs to the proxy, whatever the scheme", () => {
    expect(toProxyUrl("http://fhir.example.com/fhir/TENANT/Patient?_offset=20", BASE)).toBe("/api/fhir/Patient?_offset=20");
    expect(toProxyUrl(`${BASE}?_getpages=x`, BASE)).toBe("/api/fhir?_getpages=x");
    expect(toProxyUrl(`${BASE}/Patient/1/_history/2`, BASE)).toBe("/api/fhir/Patient/1/_history/2");
  });

  it("leaves other URLs alone", () => {
    expect(toProxyUrl("https://other.example.com/fhir/Patient", BASE)).toBe("https://other.example.com/fhir/Patient");
    expect(toProxyUrl("https://fhir.example.com/fhir/TENANT2/Patient", BASE)).toBe("https://fhir.example.com/fhir/TENANT2/Patient");
  });

  it("rewrites Bundle links and fullUrls", () => {
    const bundle: Bundle = {
      resourceType: "Bundle",
      type: "searchset",
      link: [{ relation: "next", url: `${BASE}/Patient?_offset=20` }],
      entry: [{ fullUrl: `${BASE}/Patient/1`, resource: { resourceType: "Patient", id: "1" } }],
    };
    const out = rewriteBundleUrls(bundle, BASE);
    expect(out.link?.[0].url).toBe("/api/fhir/Patient?_offset=20");
    expect(out.entry?.[0].fullUrl).toBe("/api/fhir/Patient/1");
  });
});

describe("config", () => {
  it("accepts either variable naming style and strips a Bearer prefix", () => {
    expect(getFhirConfig({ FHIR_URL: `${BASE}/`, Bearer_Token: "Bearer abc" })).toEqual({
      ok: true,
      baseUrl: BASE,
      token: "abc",
    });
    expect(getFhirConfig({ FHIR_BASE_URL: BASE, FHIR_TOKEN: "t" }).ok).toBe(true);
  });
  it("reports missing settings without revealing values", () => {
    const result = getFhirConfig({});
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("FHIR_BASE_URL and FHIR_TOKEN");
  });
});

describe("search path", () => {
  it("uses the FHIR name parameter for partial search", () => {
    expect(patientSearchPath("  joh ")).toBe("Patient?_count=20&_sort=-_lastUpdated&_total=accurate&_elements=name%2Cgender%2CbirthDate%2Cidentifier&name=joh");
    expect(patientSearchPath("")).toBe("Patient?_count=20&_sort=-_lastUpdated&_total=accurate&_elements=name%2Cgender%2CbirthDate%2Cidentifier");
  });
});

describe("error messages", () => {
  const outcome = {
    resourceType: "OperationOutcome",
    issue: [{ severity: "error", code: "processing", diagnostics: "HAPI-0450: Failed to parse request body" }],
  };
  it("strips HAPI codes from OperationOutcome messages", () => {
    expect(outcomeMessages(outcome)).toEqual(["Failed to parse request body"]);
    expect(outcomeMessages({ foo: 1 })).toEqual([]);
  });
  it("explains common statuses", () => {
    expect(describeError(400, outcome)).toBe("The FHIR server rejected the data: Failed to parse request body");
    expect(describeError(401, undefined)).toContain("credentials");
    expect(describeError(409, undefined)).toContain("changed by someone else");
    expect(describeError(503, undefined)).toContain("(503)");
  });
});
