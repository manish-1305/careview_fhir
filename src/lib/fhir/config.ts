/**
 * Server-only FHIR connection settings.
 *
 * Read from environment variables so the bearer token never reaches the browser
 * (no NEXT_PUBLIC_ prefix). Both naming styles are accepted:
 *   FHIR_BASE_URL / FHIR_TOKEN   (documented in .env.example)
 *   FHIR_URL      / Bearer_Token (the names used in the local .env.local)
 */
export type FhirConfig =
  | { ok: true; baseUrl: string; token: string }
  | { ok: false; message: string };

export function getFhirConfig(env: Record<string, string | undefined> = process.env): FhirConfig {
  const baseUrl = (env.FHIR_BASE_URL ?? env.FHIR_URL ?? "").trim().replace(/\/+$/, "");
  const token = (env.FHIR_TOKEN ?? env.Bearer_Token ?? "")
    .trim()
    .replace(/^Bearer\s+/i, "");

  const missing: string[] = [];
  if (!baseUrl) missing.push("FHIR_BASE_URL");
  if (!token) missing.push("FHIR_TOKEN");
  if (missing.length > 0) {
    return {
      ok: false,
      message: `The FHIR proxy is not configured: missing ${missing.join(" and ")} on the server.`,
    };
  }
  if (!/^https?:\/\//i.test(baseUrl)) {
    return { ok: false, message: "FHIR_BASE_URL must start with http:// or https://." };
  }
  return { ok: true, baseUrl, token };
}
