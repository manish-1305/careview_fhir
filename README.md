# CareView: pre-visit patient review on FHIR R4

**Who it's for:** a family doctor (GP) about to see a patient with long-term conditions, with a few minutes before the appointment to catch up on their record.

**The problem:** the answers to "what is out of range?", "what has changed since the last check-up?" and "what are they on?" are usually spread across separate screens for vital signs, lab results, problems and prescriptions.

**What CareView does:** every patient opens with a **Before this visit** summary that answers those three questions, each line linked to the evidence below: vital-sign charts, lab results with trends, conditions, medications and a clinical timeline. Everything is read live from a FHIR R4 server, with no local or mock data.

Built for the [Medblocks FHIR App Challenge](https://medblocks.com/training/courses/fhir-app-challenge). Live at https://careview-fhir.vercel.app: a short landing page explains the app, and **Open the app** goes to the patient list at `/patients`.

- **Week 1:** list (`/patients`), search, filter (gender, age), create and edit patients.
- **Week 2:** patient details page at `/patient/[id]`.
- **Beyond the brief:** the Before this visit summary; lab results with trends and flags; a clinical timeline; metric/US units.

### Before this visit

| Column | What it lists | Example (Livia Cartwright) |
|---|---|---|
| Needs attention | Vitals out of range at the last check-up, and lab results since the check-up before it that are out of range, most severe first. "New" marks a result that was in range last time. | Creatinine 3.13 mg/dL (very high, was 2.83); triglycerides 157 (high, new) |
| Changed since then | Problems that started or resolved, medication courses started or finished, and lab results back in range, newest first. | Viral sinusitis May–Jun 2025; amoxicillin course, completed |
| Ongoing | Active problems and current medications. | Hyperlipidemia, osteoarthritis of knee…; Simvastatin, Naproxen |

It uses only the data the page already loads (no extra FHIR requests), states facts from the record, and flags against typical adult ranges: it is not a diagnosis or advice. If there is only one check-up, changes are counted over the last year of the record.

## How it works

```
Browser ──fetch──▶ /api/fhir/<path>?<params>   (Next.js route handler: the FHIR proxy)
                        │  adds Authorization: Bearer <token>
                        │  caches read-only clinical searches (see below)
                        ▼
                   FHIR_BASE_URL/<path>?<params>   (HAPI FHIR R4 server)
```

- **Backend FHIR proxy** ([src/app/api/fhir/[[...path]]/route.ts](src/app/api/fhir/[[...path]]/route.ts)) forwards every method and search parameter unchanged and adds the bearer token on the server. The token never reaches the browser.
  - Returns the server's status and body as-is, so FHIR `OperationOutcome` errors reach the UI.
  - Rewrites the server's absolute paging links (`Bundle.link`) and `Location` headers to `/api/fhir/...`.
  - Rejects path traversal and times out after 110 s with a 504.
  - Logs method, path and status only. Query strings can contain patient names, so they are not logged.
- **No local or mock data.** Every list, read and write goes to the FHIR server through the proxy.

## Week 1: patient management

| Feature | FHIR interaction |
|---|---|
| List patients: name, gender, date of birth (with age), MRN; 20 per page; click a row to open it | `GET Patient?_count=20&_sort=-_lastUpdated&_total=accurate&_elements=name,gender,birthDate,identifier`, then the Bundle's `next`/`previous` links |
| Search by name (partial, case-insensitive, debounced, kept in the URL as `?q=`) | `GET Patient?name=<term>` |
| Filter by gender and age band (kept in the URL as `?gender=` / `?age=`) | `gender=female`; age as `birthdate` prefixes, e.g. 40–64 → `birthdate=le1986-11-29&birthdate=gt1961-11-29` |
| Create patient | `POST Patient` |
| Edit patient | `GET Patient/{id}` (latest version), then `PUT Patient/{id}` with `If-Match` |

- **Validation** (zod, shown inline on each field):
  - Names are required: letters (accents allowed), spaces, hyphens, apostrophes and periods, up to 50 characters.
  - Gender must be one of `male | female | other | unknown`.
  - Date of birth must be a real `YYYY-MM-DD` date, not in the future, and not before 1900.
- **Edits are non-destructive.** Only the official name, gender and birth date change. Identifiers, contact details, address and other names are kept. A generated narrative is dropped because it would still show the old values. `If-Match` turns a concurrent edit into a clear message instead of a silent overwrite.

## Week 2: patient details (`/patient/[id]`)

| Section | FHIR request | Shown as |
|---|---|---|
| Demographics | `GET Patient/[id]` | Name, gender, date of birth with age, MRN; summary chips (active problems, current medications, last vitals) |
| Before this visit | (the data of the sections below) | Needs attention · Changed since then · Ongoing (see the top of this README) |
| Vital signs | `GET Observation?subject=Patient/[id]&code=<brief's codes>,85354-9,8480-6,8462-4` | Latest-value tiles; one time-series line chart per vital, with BP as two lines (systolic + diastolic); **Charts ⇄ Table** toggle |
| Lab results | `GET Observation?subject=Patient/[id]&category=laboratory` | One row per test, grouped by panel (lipids, diabetes, kidney, liver, blood count, urinalysis, infection tests): latest value, change since the previous result, trend sparkline, typical range, flag; expandable full history; **All ⇄ Out of range** filter |
| Conditions | `GET Condition?patient=[id]` | Table: condition name + onset date (+ type and status), Active / All |
| Medications | `GET MedicationRequest?patient=[id]&_include=MedicationRequest:medication` | Table: medication name + status (+ frequency, reason, order history), Current / All |
| Clinical timeline | (the same data) | Problems and medications as bars on one time axis, with vital-sign visits as ticks |

### Problems with this server's data, and how the app handles them

- **The brief's vitals query returns no blood pressure.** Its code list uses `55284-4`, but every BP reading on this server is a `85354-9` panel, with systolic `8480-6` and diastolic `8462-4` as components. The literal query gives an empty BP chart for every patient. The app sends all of the brief's codes, adds `85354-9`, and reads the two values from `component[]`. Stand-alone systolic/diastolic observations are also supported.
- **Codes are matched on any coding, not just the first.** SpO2 is coded `[2708-6, 59408-5]`, so the brief's code is the second one. Temperature is `[8310-5, 8331-1]`.
- **14% of medication requests use `medicationReference`.** The query adds `_include=MedicationRequest:medication` so those show a drug name instead of an ID.
- **Medications are mostly repeat orders.** Simvastatin, for example, is ordered yearly, 9 times. Orders are grouped into one row per drug, with an expandable order history.
- **Lab results carry no reference ranges or interpretation.** Flags come from a table of common adult reference ranges per LOINC code ([src/lib/clinical/labs.ts](src/lib/clinical/labs.ts)), sex-specific where it matters (blood count, creatinine). A result's own `referenceRange` or `interpretation` wins when a server sends one. Two tests are shown without a range rather than flagged wrongly: globulin is labelled g/L but its values are g/dL, and platelet distribution width values fit no published range. Qualitative results that read "Detected" or "Positive" are flagged at any age.
- **About 60% of conditions are SNOMED findings or situations,** such as employment or "Medication review due". The semantic tag is removed from the name and shown as a type, which you can filter on.

### Vitals in detail

- **Charts:**
  - All charts share one time axis, so a visit lines up vertically across them.
  - Hovering a date shows that visit's values in every chart at once (synchronised tooltips).
  - The typical adult range is shaded behind each line. BP shows reference lines at 120 and 80.
  - Range presets (1Y / 3Y / 5Y / All) are anchored to the latest reading.
- **Table:** a clinical flowsheet with one row per visit and one column per vital, newest first. It doubles as the charts' accessible alternative.
- **Flags:**
  - Readings outside typical adult ranges are flagged: ACC/AHA 2017 categories for BP; standard ranges for HR, RR, temperature, SpO2 and BMI.
  - A flag always has an icon and a word, never colour alone.
  - Flags apply only to readings taken at 18 or older. For a child, ranges and flags are switched off and the page says so.
- **Units:** a metric ⇄ US toggle (°C/°F, kg/lb, cm/ft-in), remembered per browser.
- **Colours:** the chart palette was checked for colour-blind safety, chroma and contrast in light and dark mode.

### Speed: designing around a slow server

The challenge server takes 15–60 s for each clinical search, and it processes requests roughly one at a time, so running them in parallel doesn't help. A full patient page is about 60–90 s of server time. So:

1. **Demographics show in about 0.2 s.** Each section loads on its own, with a skeleton and an elapsed-seconds notice, and appears as soon as its data arrives.
2. **Server-side cache** (`'use cache: remote'`, [src/lib/fhir/cached-search.ts](src/lib/fhir/cached-search.ts)):
   - Applies to read-only clinical searches (Observation, Condition, MedicationRequest). Patient is never cached.
   - After the first view, a patient's page loads in milliseconds for everyone.
   - Entries refresh in the background after 15 min and are dropped after 12 h. Errors are not kept.
   - Each section shows how old its data is.
3. **Browser cache** (TanStack Query): going back to a patient within the session is instant.
4. **Prefetch:** resting the pointer on a list row for 0.5 s starts that patient's queries. This is capped at 3 patients per list visit, because every request queues on the server.

Other touches: print stylesheet (Print button), sticky section nav with live counts, view and range kept in the URL (`?view=table&range=5y`), dark mode, responsive down to 390 px.

## Efficient use of the FHIR API

- **The server filters.** `name=`, `gender=` and `birthdate=` for the list; `patient=` / `subject=` for one patient's records; `code=` for only the 8 vital signs and `category=laboratory` for labs, instead of every observation.
- **The server sorts and pages.** `_sort=-_lastUpdated` and `_count=20` for the list. Next/Previous follow the Bundle's own `next`/`previous` links, so only one page is ever downloaded. `_total=accurate` gives the "1–20 of N" count.
- **Only the fields needed.** The list asks for `_elements=name,gender,birthDate,identifier`, which halves the response. Full records are read with `GET Patient/{id}` only when one is opened or edited.
- **No N+1 requests.** `_include=MedicationRequest:medication` returns prescriptions and the drugs they reference in one Bundle.
- **One request per clinical section.** Charts, trends and the timeline need the whole history, so vitals, labs, conditions and medications each use a single `_count=500` search (following `next` links if there is more), rather than many small pages.
- **Measured (live site, cache bypassed, 28 Nov 2026):** every list, read and clinical search returned in 0.2–0.35 s. Repeat clinical views come from the server cache in milliseconds.

## Run locally

Requires Node 20.9+ (developed on Node 22).

```bash
npm install
cp .env.example .env.local   # then fill in FHIR_BASE_URL and FHIR_TOKEN
npm run dev                  # http://localhost:3000
```

The proxy also accepts the variable names `FHIR_URL` / `Bearer_Token`.

## Tests

```bash
npm test                 # 75 unit tests: validation, mapping, proxy helpers, list filters, vitals/labs/conditions/medications parsing, the visit summary, flags, units, chart scales
npx playwright test      # end to end against the real server (slow on a cold cache)
```

What the end-to-end suite covers:
- Week 1: list; gender and age filters; validation; create → search → edit → details; error + retry; phone width.
- Week 2: row click → `/patient/[id]`; the Before this visit summary; 8 charts with a two-line BP chart; table toggle; units; lab panels, flags and history; conditions and medications; timeline; mocked error and empty states.

It creates one clearly named test patient and deletes it afterwards. Set `E2E_BASE_URL` to test a running build. On Windows, run tooling from a `C:\...` path (capital drive letter), because a lowercase `c:\` makes Vitest load itself twice.

## Project layout

```
src/app/api/fhir/[[...path]]/route.ts   FHIR proxy (+ cache routing)
src/app/page.tsx                        landing page (features, screenshots of the real app)
src/app/patients/page.tsx               patient list
src/app/patient/[id]/page.tsx           patient details
src/components/patients/                list, form, form dialog
src/components/patient-details/         header, Before this visit card, vitals (tiles, charts, flowsheet), labs, conditions, medications, timeline
src/components/ui/                      button, field, dialog, toast, alert, segmented control
src/lib/fhir/                           proxy helpers, upstream fetch, server cache, browser client, search paging
src/lib/clinical/                       vitals/labs/conditions/medications parsing, visit summary, flags, units, chart scale, queries
src/lib/patient/                        validation schema, FHIR ⇄ form mapping, display formatting
e2e/                                    Playwright tests
```
