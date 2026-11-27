# FHIR App Challenge — Build Plan

Challenge: https://medblocks.com/training/courses/fhir-app-challenge
Goal: a practitioner-facing app. Week 1 = patient management (list / create / edit / search).
Week 2 = the patient details page, which is where submissions stand apart from each other.
Submission needs a **deployed URL** (deployment planned after the build is complete).

Status key: `[ ]` todo · `[~]` in progress · `[x]` done

---

## Decisions

| Topic | Choice | Why |
|---|---|---|
| Framework | **Next.js 16 (App Router) + TypeScript** | One project holds both the browser UI and the backend proxy (route handler), and deploys as one unit |
| FHIR proxy | `src/app/api/fhir/[[...path]]/route.ts` (optional catch-all) | Forwards every method + query string + body and adds `Authorization: Bearer …` server-side. Optional catch-all because HAPI paging links can point at the bare base URL (`?_getpages=…`) |
| UI | Tailwind CSS v4 + small hand-built components (no shadcn) | Less setup friction on Next 16; native `<dialog>` gives focus trap + Esc for free |
| Forms / validation | react-hook-form + zod | One schema drives both the inline field errors and the final check before submit |
| Data fetching | plain `fetch` to `/api/fhir/...` via a small typed client | The brief asks for `fetch` from the browser |
| FHIR types | `@types/fhir` (`fhir/r4`) | Typed `Patient`, `Bundle`, `OperationOutcome` |
| Tests | Vitest (38 unit tests) + Playwright (5 end-to-end tests against the real server) | |
| Hosting | Vercel (env vars set in its dashboard) | Free, proxy runs as a serverless function (`maxDuration = 60`) |

Secrets live in `.env.local` (git-ignored, server-only). The proxy accepts `FHIR_BASE_URL`/`FHIR_TOKEN` or `FHIR_URL`/`Bearer_Token`.

---

## Week 1 — Patient management ✅ built and tested

### 0. Setup
- [x] Scaffold Next.js 16 + TS + Tailwind + ESLint at `fhir_task/` root
- [x] zod, react-hook-form, lucide-react, @types/fhir, vitest, @playwright/test
- [x] `.env.local` (yours) + `.env.example` with blank values
- [x] `.gitignore` covers `.env*` except `.env.example`, plus Playwright output
- [x] Smoke test of the server: HAPI FHIR 8.8.1, R4 (4.0.1), 10 Synthea patients, 769 vital-sign Observations
- [ ] `git init` + GitHub repo (do with deployment)

### 1. Backend FHIR proxy
- [x] GET / POST / PUT / PATCH / DELETE / HEAD
- [x] Upstream URL = base + path + original query string (untouched)
- [x] Adds `Authorization: Bearer`, `Accept: application/fhir+json`, `Content-Type` on bodies
- [x] Forwards `If-Match`, `If-None-Match`, `If-None-Exist`, `Prefer`; drops cookies and host headers
- [x] Returns upstream status + body as-is (OperationOutcome reaches the UI)
- [x] Forwards `ETag` / `Last-Modified`; rewrites `Location` / `Content-Location`
- [x] Rewrites Bundle `link[].url` and `entry[].fullUrl` to `/api/fhir/...` (handles http-vs-https mismatch the server produces)
- [x] Rejects `..` and non-FHIR path segments (400); 55 s timeout → 504 OperationOutcome; browser cancel → upstream fetch cancelled too
- [x] Clear 500 if env vars are missing (names only, no values)
- [x] Logs method, path, status, duration — never the token or query string (patient names = PHI)

### 2. FHIR client + helpers
- [x] `lib/fhir/client.ts`: `fhirFetch`, `FhirRequestError`, readable messages per status (401/403, 404, 409/412, 4xx, 5xx, 504, network)
- [x] `lib/fhir/patients.ts`: `searchPatients`, `getPatient` (+ETag), `createPatient`, `updatePatient` (If-Match)
- [x] `lib/patient/format.ts`: official → usual → current name fallback, `name.text`, "Unnamed patient"; partial birth dates; age in y/mo/d; MRN lookup
- [x] `lib/patient/schema.ts` + `mapper.ts`
- [x] Unit tests

### 3. List patients
- [x] `Patient?_count=20&_sort=-_lastUpdated&_total=accurate` — newest first
- [x] Columns: Patient (avatar, name, MRN) · Gender · Date of birth + age · Edit
- [x] Paging via Bundle `next`/`previous`; "1–20 of N"
- [x] Skeleton on first load; dimmed rows + progress bar on refresh; "server is responding slowly" notice after 4 s
- [x] Empty states (no patients / no search match)
- [x] Error banner with parsed message + Try again
- [x] Name links to `/patients/[id]` (header + Edit; clinical sections are Week 2 placeholders)

### 4. Search by name
- [x] Debounced (300 ms) `Patient?name=<term>` — FHIR prefix match, case-insensitive, any name part
- [x] ~~`name:contains` toggle~~ — dropped: this server returns an error for `:contains`
- [x] Search kept in the URL (`?q=`); clear button; Esc clears; `/` focuses search
- [x] Stale requests aborted with `AbortController`

### 5. Create patient
- [x] Dialog form: Given name(s), Family name, Gender (4-way segmented radio), Date of birth (date input with `min`/`max`)
- [x] Validation: required; letters incl. accents / space / hyphen / apostrophe / period; ≤ 50 chars; gender in fixed set; real calendar date; not in the future; ≥ 1900-01-01
- [x] Live "Age today: N years" hint
- [x] `POST Patient` with `name[0].given[]`, `name[0].family`, `gender`, `birthDate`
- [x] On success: close, toast, return to page 1, refresh, highlight the new row; on error: form stays open with the server message

### 6. Edit patient
- [x] Edit fetches the latest version first, then pre-fills the same form
- [x] Merges into the fetched resource: keeps identifiers, telecom, address, extensions, maiden/other names, prefixes
- [x] Drops a *generated* narrative (it would still show the old name)
- [x] `PUT Patient/{id}` with `If-Match: W/"<version>"` → clear message on 409/412
- [x] Refresh + highlight + toast on success

### 7. Polish & quality
- [x] Responsive (table ≥ md, cards on phones; no horizontal scroll at 390 px)
- [x] Labels, `aria-describedby`/`aria-invalid`, `role=alert` errors, `aria-live` counts/toasts, reduced-motion respected
- [x] Dark mode via `prefers-color-scheme` tokens (not yet visually reviewed)
- [x] Playwright: list · validation · create → search → edit (checks POST body + If-Match header) → details · error + retry · mobile
- [x] `next build` passes; production server smoke-tested

### 8. Ship
- [x] README (architecture, features, run, tests)
- [ ] Deploy to Vercel with env vars (planned after Week 2)
- [ ] Submit the deployed URL

### Findings worth knowing
- **The challenge server is slow for searches**: any search returning more than one patient takes ~12–15 s (counts and single reads are ~0.2 s). It was fast earlier in the day, so it's load or deliberate. The app handles it (slow notice, 55 s proxy timeout, cancel on new search). Expect the same for Week 2's Observation searches → fetch sections in parallel and render each as it arrives.
- HAPI `_sort=family` silently drops patients without that value (6 of 10 returned) → no name sort.
- Windows: run tooling from `C:\...` (capital C). From `c:\...`, Vitest loads twice and Turbopack missed CSS edits.

---

## Week 2 — Patient details page

### Requirements (from the brief)
- Each patient in the list is clickable → **`/patient/[id]`** (singular; today the page is `/patients/[id]` → move it, keep a redirect)
- Top: demographics from `GET /Patient/[id]` — full name, gender, date of birth
- Vitals: `GET /Observation?subject=Patient/[id]&code=8867-4,8310-5,9279-1,59408-5,8302-2,29463-7,39156-5,55284-4`
  - One time-series line chart per vital: heart rate, temperature, respiratory rate, SpO2, height, weight, BMI
  - Blood pressure: systolic (8480-6) + diastolic (8462-4) as two lines on one chart
  - Toggle above the section: **chart view ⇄ table view**; table shows each reading with date + value
- Conditions: `GET /Condition?patient=[id]` → table with condition name + onset date
- Medications: `GET /MedicationRequest?patient=[id]` → table with medication name + status

### What the real data looks like (surveyed all 11 patients, 2026-11-24)

| Finding | Consequence for the build |
|---|---|
| **No blood pressure matches the brief's query.** Every BP reading is `85354-9` (BP panel) with systolic/diastolic as `component`s; there is no `55284-4` anywhere. The literal query → an empty BP chart for every patient. | Add `85354-9` to the code list (keep all the brief's codes, incl. `55284-4`). Read systolic/diastolic from `component[]`; also accept stand-alone 8480-6 / 8462-4 observations. Say so in the README — likely a deliberate trap. |
| SpO2 is coded `[2708-6, 59408-5]` — the brief's code is the **second** coding. Temperature is `[8310-5, 8331-1]`. | Match a vital on **any** coding, never `coding[0]`. |
| Volume per patient: vitals 16–82, BP 3–18 visits, conditions 13–57, med requests 4–64. Temp has 0–2 readings, SpO2 0–1 (Synthea records them only when ill). | Charts must handle 0 / 1 / 2 points gracefully (single reading → value card, not an empty axis). |
| Readings come in visits: ~5–6 vitals share one `encounter` + timestamp. | Table view = **flowsheet**: one row per visit, one column per vital — the format clinicians use. |
| Conditions: 307 total, 79 active. Only ~40% are `(disorder)`; the rest are `(finding)` / `(situation)` — employment, "Medication review due", social isolation, education level. | Strip the SNOMED semantic tag from the name, show it as a type chip, filter **Active / All** and **Disorders / Findings / Situations**. Sort by onset, newest first; show resolved date. |
| Meds: 23 of 166 use `medicationReference` (separate Medication resource) instead of `medicationCodeableConcept`. | Request `&_include=MedicationRequest:medication` and resolve the reference; never show a raw id. |
| Meds are mostly **repeat orders** (Simvastatin ×9, yearly). 26 active / 140 completed. Reason via `reasonReference.display`; dosage usually only a timing (`1×/day`). | Group by drug: one row per medication with status, first/last ordered, order count, reason, frequency; expand a row for its order history. Default to **Active**. |
| One patient ("katro") has no clinical data at all. | Proper empty states per section. |
| 4 patients are children (9–17 y). | Adult normal ranges don't apply → no abnormal flags under 18 (say so in the UI). |

### The constraint that shapes everything: the server is very slow

| Query (one patient) | Time |
|---|---|
| Vitals (brief's codes + 85354-9) | **20–63 s** |
| Conditions | 18–35 s |
| MedicationRequests | 13–39 s |
| Patient read by id | 0.2 s |

- Cost scales with the number of **matching** resources (~0.5 s each); a query with 0 matches returns in 0.4 s.
- Parallel requests **don't help** — the server processes them roughly serially: 8 per-code vitals queries in parallel = 50 s wall vs 38 s for one combined query. Paging (`_count=10`) still took 28 s for the first page.
- A full patient page (~120 resources) is therefore **~60–90 s of server time** no matter how it's sliced.

Strategy:
1. **Demographics instantly** (read by id), every section renders its own skeleton, progress and errors — the page is usable while data streams in.
2. **Exactly one request per section**, all started at once on page load (no extra per-code or per-page requests). Each section appears as soon as its own data arrives (meds and conditions typically before vitals).
3. **Client cache** (TanStack Query, stale-while-revalidate): going back to the list and into the same patient again is instant; editing the patient invalidates only the Patient query.
4. **Prefetch on intent**: hovering/focusing a patient row in the list for >150 ms starts that patient's queries.
5. *(Decision needed)* **Server-side cache in the proxy** for read-only clinical searches (Observation / Condition / MedicationRequest, 10-min TTL, stale-while-revalidate via Next `use cache`). Patient reads/writes never cached. Makes the demo fast for reviewers after the first view; the trade-off is caching (synthetic) clinical data on the server.
6. Honest waiting UI: elapsed timer per section after 4 s ("Loading vitals… 18 s — this server is slow"), never a frozen spinner.

### Page design

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ← All patients                                                               │
│ (LC)  Livia Argentina Cartwright                               [ Edit ]       │
│       Female · 4 Jun 1958 (68 y) · MRN 5a679223…                              │
│       ● 3 active problems   ● 2 active meds   ● Last vitals 10 Sep 2025       │
├─ sticky section nav: Vitals · Conditions (8) · Medications (2) ──────────────┤
│ VITAL SIGNS                         [ Chart | Table ]   [1Y 3Y 5Y All]        │
│ ┌BP──────┐┌HR─────┐┌RR─────┐┌Temp───┐┌SpO2───┐┌Wt─────┐┌Ht─────┐┌BMI────┐    │
│ │102/66  ││ 95    ││ 15    ││39.1°C ││ 79 %  ││77.7kg ││167 cm ││ 27.7  │    │  ← latest-value tiles:
│ │mmHg  ✓ ││/min ▲ ││/min   ││ ⚠ High││ ⚠ Low ││ ▼1.2  ││       ││⚠ Over │    │    value, delta vs previous,
│ │Sep 2025││~~~~~~ ││~~~~~~ ││Dec 2020││Dec 2020││~~~~~~ ││~~~~~~ ││~~~~~~ │    │    flag (icon + word), sparkline
│ └────────┘└───────┘└───────┘└───────┘└───────┘└───────┘└───────┘└───────┘    │    click → jumps to its chart
│ Chart view: 2-column grid of chart cards, shared time axis, synced crosshair  │
│ ┌ Blood pressure  mmHg ─────────────┐ ┌ Heart rate  /min ───────────────────┐ │
│ │ ░░░░ normal band ░░░░  ─● systolic│ │ ░░░ 60–100 ░░░   ──●──●──●         │ │
│ │ ──●──●──●──●  ─● diastolic        │ │                                     │ │
│ └───────────────────────────────────┘ └─────────────────────────────────────┘ │
│ Table view (flowsheet): Date | BP | HR | RR | Temp | SpO2 | Wt | Ht | BMI      │
│   newest first, out-of-range cells flagged, sticky header + date column       │
├──────────────────────────────────────┬───────────────────────────────────────┤
│ CONDITIONS  [Active 8 | All 41]      │ MEDICATIONS  [Active 2 | All 15]      │
│ [Disorders][Findings][Situations]    │ Medication        Status  Since  Why  │
│ Condition          Type   Onset      │ Simvastatin 10 mg ●Active 2017 Hyper… │
│ Hyperlipidemia     disord 2017 (9 y) │   ▸ 9 orders, daily                   │
│ Osteoarthritis knee disord 2017      │ Naproxen 220 mg   ●Active 2017 Osteo… │
└──────────────────────────────────────┴───────────────────────────────────────┘
```

Interaction details:
- **Synced crosshair**: hovering a date in any chart shows the same visit in every chart (Recharts `syncId` + `syncMethod="value"` on a shared time domain) — "what were all the vitals at that visit?"
- **Tooltip**: value (bold) + unit + date + flag; keyboard-focusable points; ≥24 px hit area.
- **Normal-range band** shaded behind each line (adults only); BP uses systolic < 120 / diastolic < 80.
- **Time-range presets** in one row above the charts (1Y / 3Y / 5Y / All, default All) — scope charts, tiles' deltas and the table together.
- **View toggle + range kept in the URL** (`?view=table&range=5y`) so a reload or shared link keeps them.
- Charts follow the dataviz rules: one hue per single-series chart (no legend; title names it), BP = 2 series → legend + direct end labels, 2 px lines, ≥ 8 px points with surface ring, hairline recessive grid, no dual axes, status colors only with icon + word.
- Mobile: tiles scroll horizontally, charts stack 1-column, flowsheet becomes per-visit cards, conditions/meds stack.

Abnormal flags (adults ≥ 18 only; values from common adult references, shown as "outside typical adult range", not a diagnosis):

| Vital | Typical adult range | Flag |
|---|---|---|
| Blood pressure | < 120 / < 80 mmHg | Elevated 120–129/<80, High ≥ 130 or ≥ 80, Crisis ≥ 180 or ≥ 120 (ACC/AHA 2017) |
| Heart rate | 60–100 /min | Low / High |
| Respiratory rate | 12–20 /min | Low / High |
| Temperature | 36.1–37.2 °C | Fever ≥ 38.0 °C, Low < 35.0 °C |
| SpO2 | ≥ 95 % | Low < 95 %, Critical < 90 % |
| BMI | 18.5–24.9 | Under / Overweight 25–29.9 / Obese ≥ 30 |
| Height, weight | — | no flag (trend only) |

### Build order — ✅ built and tested (2026-11-24)

**0. Route + data layer**
- [x] Move page to `/patient/[id]`; `/patients/[id]` redirects; list rows/name link there (whole row clickable, Edit button still separate)
- [x] Add `@tanstack/react-query` (+ provider) and `recharts`
- [x] `lib/clinical/vitals.ts`: `VITALS` config (label, LOINC codes, unit, decimals, adult range, flag rules); query builder (brief's codes + 85354-9 + 8480-6/8462-4, `_count=500`, follow `next` links); parser → `VitalReading { kind, date, value | systolic/diastolic, unit, encounter }` matching any coding; group-by-visit for the flowsheet; latest + previous for deltas
- [x] `lib/clinical/conditions.ts`: clean name + semantic type, clinical status, onset/abatement, sort
- [x] `lib/clinical/medications.ts`: `_include` resolution (codeable concept or reference), group by RxNorm code, status rollup, reason, frequency text
- [x] Unit tests with trimmed fixtures from the real (synthetic) data: BP components, SpO2 second coding, single/zero readings, medication reference, grouping, flags incl. child patient

**1. Page shell**
- [x] Demographics header (name, gender, DOB + age, MRN, Edit) + summary chips filled in as sections load
- [x] Sticky section nav with counts / loading dots
- [x] Per-section states: skeleton → slow notice with elapsed seconds → content / empty / error + retry

**2. Conditions + Medications**
- [x] Conditions table: name, type chip, onset (+ "9 y"), status (resolved date) · Active/All · type filter · counts
- [x] Medications table: grouped rows, status badge, since/last ordered, reason, frequency · Active/All · expandable order history

**3. Vitals — tiles + charts**
- [x] Latest-value tiles with delta, flag, sparkline; click → scroll to chart
- [x] Chart cards (Recharts): shared time domain, synced crosshair, tooltip, normal band, BP 2-line with legend, 0/1-point handling
- [x] Range presets

**4. Vitals — table view**
- [x] Chart ⇄ Table toggle (URL-backed); flowsheet table with flags, sticky header/first column; mobile cards

**5. Performance**
- [x] TanStack Query cache + invalidation after edit; prefetch on row hover/focus
- [x] proxy-side `'use cache: remote'` for clinical searches (verified: repeat loads 1 ms)

**6. Polish + tests**
- [x] Responsive pass (390 px, no horizontal scroll), dark-mode visual review, table alternative to charts, print stylesheet
- [ ] Keyboard navigation *through chart points* (charts are mouse-hover; the flowsheet carries every value for keyboard/screen-reader users)
- [x] Playwright: navigate from list → `/patient/[id]`; demographics; BP chart has two lines; toggle chart ⇄ table; conditions + meds tables; empty patient; slow/error states via route mocks
- [x] Validate chart palette with the dataviz validator (light + dark)

**Stretch (only if time allows)**
- [x] Clinical timeline strip: condition and medication spans on the same time axis as the vitals charts
- [x] Unit toggle (metric ⇄ US: °C/°F, kg/lb, cm/ft-in)

## Decisions (2026-11-24)
1. Server-side cache for clinical searches: **yes** (patients never cached).
2. Theme: **general clinic** ("CareView" kept as the name).
3. Extras: **both** — clinical timeline and metric ⇄ US units.

### Learned while building Week 2
- Browsers send `Cache-Control: no-cache` on `fetch(..., {cache: "no-store"})` → the cache-bypass switch is a custom `x-fhir-cache: bypass` header.
- Big searches can exceed 60 s (child with 82 vitals: 63 s) → upstream timeout 110 s, route `maxDuration` 120 s.
- `revalidateTag` in the same request that refills an entry invalidates the new entry too → no "force refresh"; stale-while-revalidate (15 min) instead.
- In `next dev`, `use cache` entries are dropped on every hot reload (HMR hash is in the key) — measure cache behaviour with `next build && next start`.
- The server queues requests: prefetch is capped (0.5 s hover dwell, 3 patients per list visit) so it can't starve the list/search.

## Next
- Deployment (Vercel) — plan together: env vars, `maxDuration`, warm the cache for the synthetic patients after deploy.
