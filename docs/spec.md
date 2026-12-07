# Dhafra EcoWatch: Build Specification

**From a one-minute report to a verified clean-up, and data that prevents the next one.**

| | |
|---|---|
| Event | Tatweer Hackathon, Edition 2, Al Dhafra (Abu Dhabi, UAE) |
| Track | Track 1: Environment ("Protecting Al Dhafra's water and nature"; home of the Ma Hawa Environment Award) |
| Team | Fomy: Mosaab Yassir Lafrimi (leader, solo) |
| Spec version | 1.0, 6 December 2026 |
| Build phase | Online, 1 to 19 December 2026 |

---

## 0. Instructions for the build agent (read first)

You are building the MVP described in this file. Follow these rules exactly.

1. **All code must be new and written during the hackathon.** Hackathon terms: "All code must be written during the hackathon. Pre-built solutions are not permitted. Teams will use a provided Git repository. Commit history may be reviewed." Do not copy code from any earlier project, including the team's earlier app "HoTH". Ideas may be reused; code may not.
2. **Work in the Git repository the organisers provide.** Commit small and often, with clear messages, so the history shows the work happening during the build phase.
3. **The project must be open source.** By taking part, teams agree to open-source their submissions. Add an MIT `LICENSE` unless the team says otherwise.
4. **Everything is in English** (code, comments, docs, submission text). The app UI is Arabic and English.
5. **Never commit secrets.** API keys live in environment variables only, on the server. Add `.env.example`, never `.env`.
6. **Honesty in the product and docs.** Label demo data and AI-generated images as such. Never claim a result you did not measure. Every AI output is shown as a suggestion with a confidence level and a reason.
7. **Prefer the simplest thing that works.** One person builds this in about 10 days. Section 7 lists the build order; ship each milestone before polishing.
8. When something in this spec is impossible or unclear, choose the safest reasonable option, write it down in `docs/decisions.md`, and continue.

---

## 1. Hackathon context and deadlines

All deadlines are 23:59 UAE time (UTC+4). Every submission is made on the team's dashboard.

| Date | Milestone | Requirement | Pass or fail |
|---|---|---|---|
| 1 Dec | Build phase starts | Challenges released | n/a |
| 5 Dec | Check-in 1 | Team, track and problem (submitted) | No |
| **10 Dec** | **Check-in 2** | **Plan and first piece of work** | No |
| **15 Dec** | **Milestone 3** | **Working core, tested with at least 2 real people** | **Yes** |
| **19 Dec** | **Final submission** | **Working MVP and all proof** | **Yes** |
| 21 to 23 Dec | Judging | Top 10 per track announced 23 Dec | n/a |
| 27 Dec | Environment demo day and closing | Wedding Hall, Mezaira'a, Liwa (in person, top 10 only; travel provided) | n/a |

What the organisers say a strong Environment entry shows: **what you are protecting, what threatens it, and evidence that your solution reduces the harm.** Their general advice: pick one place, one group of people and one problem, build the smallest thing that genuinely helps them, and prove that it works. Judging criteria in detail will be announced later. Submissions must be in English. All AI tools are encouraged.

Relevant Track 1 example ideas from the organisers: "Spot pollution early, such as oil sheens or waste on beaches, and alert the right people"; "Track and protect marine life or desert animals"; "Help visitors and residents keep beaches and campsites clean"; "Turn data about the environment into something people actually act on."

---

## 2. The problem

| | |
|---|---|
| **Place** | The open desert camping areas around Tal Moreeb, Liwa, Al Dhafra. Liwa International Festival runs there from 11 Dec 2026 to 2 Jan 2027, and visitors camp across the dunes in tents, caravans and RVs. |
| **People** | Liwa's camel owners and herders, whose herds graze the same dunes that campers use. |
| **Threat** | Plastic bags, rope and food waste left at camps, spread by wind into dunes, trees and fences. |
| **Harm** | Camels mistake plastic for food. It forms masses called polybezoars in their stomachs (the largest examined weighed almost 64 kg); the camels stop eating and starve. |
| **Scale** | A 2021 study in the *Journal of Arid Environments* estimates plastic causes about 1% of camel deaths in the UAE: 300 of more than 30,000 camels examined by the Central Veterinary Research Laboratory in Dubai since 2008. A veterinary researcher links much of it to campers and picnickers. |
| **Timing** | Liwa International Festival 2026 drew over 700,000 visitors over 23 days, so waste peaks when camps break up. |
| **Gap** | No shared, live, verified picture of where waste is, whether it was cleaned up, or where it keeps coming back. (To confirm with herders and the municipality; see section 12.) |

---

## 3. The product in one page

Dhafra EcoWatch is a mobile-first web app (no install) with three parts.

1. **Report.** Anyone takes a live photo of waste (GPS and time stamped), optionally adds a voice note in any language, and submits. Faces are blurred on the phone before upload. AI suggests waste type, amount and risk to animals with a confidence level and reason. The reporter confirms or corrects with one tap. Nearby duplicate reports merge into one spot.
2. **Respond.** A responder (volunteer group, camp operator's crew, or the team during the pilot) sees a ranked map of open spots, claims one, cleans it and takes an "after" photo from the same place. AI compares before and after; the responder confirms. Partial clean-ups stay open with boxes drawn on what is left.
3. **Learn.** Every confirmed report is a human-checked label. A dashboard shows hotspots, waste types, peak times and time to clean-up. An anonymised dataset can be exported (CSV, GeoJSON) for the municipality and researchers. The labels also form the test set used to measure and improve the AI.

### Roles

| Role | Who | Can do | Gets |
|---|---|---|---|
| Reporter | Campers, herders, visitors, volunteers | Submit reports, confirm labels, follow their reports | See spots cleaned; points and badges |
| Responder | Named volunteer group, camp operator crew, the team | Everything a reporter can, plus see exact locations, claim, clean, verify | A ranked worklist and proof of work |
| Admin | The team | Manage responders, review flagged reports, export data | Oversight |
| Public viewer | Anyone | See the public map (rounded locations) and the insights dashboard | Transparency |

---

## 4. Scope

### 4.1 MVP (must ship by 19 Dec)

- Live-camera report flow with GPS, time, on-device face blur, AI analysis and one-tap label confirmation
- Optional voice note: record, transcribe (any supported language), translate to English and Arabic
- Duplicate merge into spots
- Deterministic priority rules on top of the AI proposal
- Responder worklist and map, claim, after-photo, AI before/after check, human confirmation
- Public map with rounded locations
- Insights dashboard and CSV/GeoJSON export
- Arabic (RTL) and English UI
- Points and simple badges for reporters
- Labelled evaluation dataset and an evaluation script with results
- `docs/model-card.md`, `docs/datasheet.md`, `docs/privacy.md`

### 4.2 Stretch goals (only after the MVP works)

- WhatsApp reporting (photo, location, voice note) via a WhatsApp API sandbox
- Offline capture queue (service worker + IndexedDB), uploads when back online
- AI "same issue" judge for duplicates (compare two photos)
- Extra UI languages (machine-translated, flagged as such)
- QR codes per site that prefill a location tag

### 4.3 Out of scope

- Identifying people, vehicles or plate numbers; fines or enforcement
- Official integration with any authority (not claimed)
- Native iOS/Android apps
- Farm irrigation leaks (next phase; same engine)

---

## 5. User stories and acceptance criteria

### US-1 Report waste (reporter)
- Opens the app link or scans a QR code; no account needed (anonymous session).
- Sees a live camera view. **No gallery picker in live mode.** Use `getUserMedia` and capture a frame from the video stream, not `<input type="file">`.
- On capture: device time and GPS (`navigator.geolocation`, high accuracy) are recorded with the accuracy in metres.
- Before upload, faces are blurred on the device (section 8.1). If blurring fails or takes more than 10 s, nothing is uploaded and the user is asked to retake.
- Image is downscaled to a max side of 1024 px, JPEG quality about 0.8.
- **Acceptance:** from opening the app to submitting takes under 60 s on a mid-range phone with a normal connection (excluding AI wait). Measure and record it.

### US-2 See and confirm the AI suggestion (reporter)
- Within about 15 s, sees: "Waste found? yes/no", waste types as chips, amount, risk to animals, a one-line reason in their UI language, confidence (high/medium/low), and numbered boxes on the photo.
- Taps "Correct" to accept, or edits types/amount and taps "Confirm".
- Clearly labelled "AI suggestion".
- **Acceptance:** each confirmation stores both the AI labels and the human labels in `label_events`.

### US-3 Voice note in any language (reporter, optional)
- Holds a button to record up to 60 s.
- Audio is transcribed, language detected, and the transcript translated into English and Arabic.
- Audio is deleted after transcription unless the reporter ticked "Keep my voice to improve the AI".
- **Acceptance:** works for at least Arabic and English; test and record at least one other language (for example Urdu or Hindi).

### US-4 Duplicate merge
- If an open spot with an overlapping waste type exists within 50 m (configurable), the report is added to that spot ("You are not alone: 3 reports here") instead of creating a new spot.
- **Acceptance:** unit tests cover the radius boundary, different types, and closed spots (never merged).

### US-5 Ranked worklist (responder)
- Signs in as a responder (invite code or magic link).
- Sees open spots sorted by priority level, then score, then age, with the reasons shown ("High: plastic bags in open desert").
- Sees exact locations and a "Navigate" link (opens the phone's map app with coordinates).
- **Acceptance:** unit test for the sort order.

### US-6 Clean and verify (responder)
- Claims a spot (status `claimed`). Cleans. Takes a live "after" photo from the same place; optionally enters kg removed and bags filled.
- AI compares before and after (section 8.3) and returns `cleaned`, `partial` or `not_cleaned`, with boxes on what remains and a reason in English and Arabic.
- Responder sees the verdict and taps "Confirm" or "Disagree" (with a short note). **The case closes only when a human confirms a `cleaned` verdict.**
- `partial` or a human "not done" puts the spot back to `open`.
- **Acceptance:** state machine unit tests (section 9.3); every transition writes an `audit_events` row.

### US-7 Public map and insights (public)
- Public map shows spots with locations rounded to about 100 m, coloured by priority and status.
- Insights page shows: open vs cleaned spots, top waste types, reports by day and hour, median time from report to clean-up, kg removed, hotspot list (spots with repeat reports), languages used, channel used.
- **Acceptance:** no public endpoint returns exact coordinates, user ids or unblurred images.

### US-8 Export (admin, public)
- `GET /api/export.csv` and `GET /api/export.geojson`: one row per spot, rounded coordinates, labels, status, timestamps, counts. No personal data.

### US-9 Hazard safety
- If the AI flags hazardous waste (needles, chemicals, gas canisters, batteries), show a full-screen safety message: "Don't touch it. Keep people and animals away." The spot is marked `critical` and flagged for the authority.
- The app never asks anyone to handle hazardous items.

### US-10 Accessibility and language
- UI language picker (Arabic, English); Arabic is fully right to left.
- Large tap targets (at least 44 x 44 px), visible focus states, screen-reader labels on every control and on photo boxes, high contrast suitable for bright sun.
- Icon-first, three-tap report flow.

---

## 6. Architecture

```
Phone browser (installable web app)
 ├─ Camera (getUserMedia) → frame capture
 ├─ Face blur (MediaPipe Face Detector, in browser) → fail closed
 ├─ Geolocation, device time
 ├─ Voice recording (MediaRecorder)
 └─ Next.js pages (Arabic/English, RTL)
        │  HTTPS (blurred JPEG only)
        ▼
Next.js server routes (Vercel)
 ├─ AI client (OpenAI-compatible, configurable base URL and models)
 │    ├─ Vision analysis   (strict JSON schema)
 │    ├─ Before/after check (strict JSON schema)
 │    ├─ Transcription + translation
 ├─ Rules: plausibility, priority, dedup, state machine (pure TypeScript, unit tested)
 └─ Supabase (Postgres + PostGIS, Storage, Auth, row-level security)
```

### 6.1 Recommended stack

| Layer | Choice | Why |
|---|---|---|
| App | Next.js (App Router), TypeScript, Tailwind CSS | One codebase for UI and server routes; fast to deploy |
| Installable app | Web app manifest + service worker | No app store; works on iPhone, Android, desktop |
| i18n | `next-intl` (or similar), `dir="rtl"` for Arabic | Arabic and English UI |
| Map | Leaflet + OpenStreetMap tiles (`react-leaflet`) | Free, no API key |
| Database | Supabase Postgres with PostGIS | Geo queries for dedup and bounding boxes |
| Storage | Supabase Storage, private bucket; signed URLs | Photos never public by default |
| Auth | Supabase anonymous sign-in for reporters; email magic link + invite code for responders | No sign-up barrier for reporters |
| On-device face blur | `@mediapipe/tasks-vision` Face Detector | Runs in the browser |
| AI | Any OpenAI-compatible API (env-configured); vision model with strict JSON output | Provider can be swapped by configuration |
| Tests | Vitest (unit), Playwright (end to end) | Standard and fast |
| Eval | Python 3.12 + `uv`, or Node script | Runs the app's exact prompts on the labelled set |
| Hosting | Vercel (app), Supabase (data) | Free tiers |

### 6.2 Environment variables (`.env.example`)

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=          # server only
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=                          # server only
AI_VISION_MODEL=                     # a vision model that supports strict JSON schema output
AI_TEXT_MODEL=                       # small text model for translation
AI_TRANSCRIBE_MODEL=                 # multilingual speech-to-text model
DEDUP_RADIUS_M=50
PUBLIC_LOCATION_DECIMALS=3           # ~100 m
MAX_GPS_ACCURACY_M=100
MAX_CAPTURE_AGE_S=120
REPORTS_PER_DEVICE_PER_HOUR=10
RESPONDER_INVITE_CODE=
DEMO_MODE=false
```

### 6.3 Repository layout

```
/app                    Next.js routes (pages + /api)
/components             UI components
/lib/ai                 AI client, prompts, JSON schemas
/lib/rules              plausibility.ts, priority.ts, dedup.ts, state.ts, geo.ts (pure, unit tested)
/lib/privacy            faceBlur.ts (browser), rounding.ts
/lib/i18n               ar.json, en.json
/supabase/migrations    SQL schema and RLS policies
/tests                  unit tests (Vitest)
/e2e                    Playwright tests
/eval                   dataset, labels, eval script, results
/docs                   model-card.md, datasheet.md, privacy.md, decisions.md, demo-script.md
README.md               What, why, how to run, how to test, results, limitations
LICENSE
```

---

## 7. Build plan (solo, about 10 days)

| Dates | Deliverable | Done when |
|---|---|---|
| Sun 6 to Mon 7 Dec | Repo set up, Next.js app, Supabase schema and RLS, camera capture, GPS, report saved, basic map | A report with photo and location appears on the map |
| Tue 8 Dec | Vision analysis with strict JSON, label confirm/correct, priority rules, dedup | Unit tests for priority and dedup pass |
| Wed 9 Dec | On-device face blur (fail closed), voice note, Arabic/English UI, deploy live link | Live link works on a phone |
| **Thu 10 Dec** | **Check-in 2**: plan + link + 1 to 2 minute screen recording | Submitted |
| Thu 10 to Fri 11 Dec | Responder sign-in, worklist, claim, after photo, before/after check, confirm, audit log | E2E test: report to verified clean-up |
| Sat 12 to Sun 13 Dec | **Field test #1**: mini clean-up with 2+ real people at a real litter site; share link with Liwa contacts | Real reports and at least one verified clean-up recorded |
| Mon 14 Dec | Fix issues from the field test | Issues logged and fixed |
| **Tue 15 Dec** | **Milestone 3** submission with test evidence | Submitted |
| 15 to 18 Dec | Insights dashboard, export, eval dataset and results, model card, datasheet, remote Liwa reports, demo video | All proof in the repo |
| **Sat 19 Dec** | **Final submission** | Submitted |

---

## 8. AI design

All prompts and JSON schemas live in one file, `lib/ai/prompts.ts` (or `prompts.json`), shared by the app and the eval script. Every AI call uses **strict JSON schema output**, a timeout of 30 s, and one retry. The app never parses free text from the model.

### 8.1 On-device privacy step (before any AI call)

- Run MediaPipe Face Detector on the captured frame; blur each detected face box (expanded by 20%) with a strong Gaussian blur or pixelation on a canvas.
- Fail closed: if the detector fails to load, throws, or exceeds 10 s, do not upload; show "Couldn't protect privacy on this photo. Please retake."
- Number plates: not reliably detectable in the browser for the MVP. Document this as a known limitation. The vision prompt instructs the model never to read or output plate numbers or describe people.
- Only the blurred JPEG is uploaded. The original never leaves the phone.

### 8.2 Vision analysis

Input: the blurred photo, scene hints (none required), UI language.

System prompt (summary; write the full prompt in `prompts.ts`):
> You analyse a photo taken in the UAE desert, at a campsite, on a beach or by a road, to help clean-up crews protect animals, especially camels, from litter. Report only what is visible. Never identify, describe or guess anything about people, vehicles or number plates. If the photo looks like a picture of a screen or a printout, or shows no waste, say so. Give short, plain reasons in English and Arabic. Return JSON only, matching the schema.

Output schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["waste_present", "plausibility", "waste_types", "amount", "animal_risk", "scene", "lighting", "boxes", "confidence", "reason_en", "reason_ar", "title_en", "title_ar"],
  "properties": {
    "waste_present": { "type": "boolean" },
    "plausibility": { "type": "string", "enum": ["ok", "screen_or_print", "too_blurry", "not_waste"] },
    "waste_types": {
      "type": "array",
      "items": { "type": "string", "enum": ["plastic_bag", "rope_or_net", "plastic_bottle", "food_waste", "glass", "metal_can", "construction_debris", "hazardous", "other"] }
    },
    "hazard_detail": { "type": "string", "enum": ["none", "needles", "chemicals", "gas_canister", "batteries", "fire_remains", "other"] },
    "amount": { "type": "string", "enum": ["none", "small", "medium", "large"] },
    "animal_risk": { "type": "string", "enum": ["low", "medium", "high"] },
    "scene": { "type": "string", "enum": ["desert_open", "campsite", "beach", "roadside", "urban", "farm", "unknown"] },
    "lighting": { "type": "string", "enum": ["day", "dusk", "night"] },
    "boxes": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["label", "x", "y", "w", "h"],
        "properties": {
          "label": { "type": "string" },
          "x": { "type": "number" }, "y": { "type": "number" },
          "w": { "type": "number" }, "h": { "type": "number" }
        }
      }
    },
    "confidence": { "type": "string", "enum": ["low", "medium", "high"] },
    "title_en": { "type": "string" },
    "title_ar": { "type": "string" },
    "reason_en": { "type": "string" },
    "reason_ar": { "type": "string" }
  }
}
```

Boxes are normalised to 0..1 relative to image width and height. Some providers require every property to be listed in `required` for strict mode; adjust (for example make `hazard_detail` required with `"none"`) if the provider rejects the schema.

Amount definitions (put them in the prompt): `small` fits in one rubbish bag; `medium` 2 to 5 bags; `large` more than 5 bags or needs a vehicle.

Animal risk guidance (in the prompt): `high` for plastic bags, plastic film, rope or nets in open desert, campsites or near vegetation, trees or fences; `medium` for other plastics and food waste; `low` for heavy items animals cannot swallow (for example large metal or construction debris).

### 8.3 Before/after check

Input: the before photo and the after photo (both blurred), the spot's waste types.

Output schema:

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["verdict", "same_location_likely", "remaining", "confidence", "reason_en", "reason_ar"],
  "properties": {
    "verdict": { "type": "string", "enum": ["cleaned", "partial", "not_cleaned"] },
    "same_location_likely": { "type": "boolean" },
    "remaining": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["label", "x", "y", "w", "h"],
        "properties": {
          "label": { "type": "string" },
          "x": { "type": "number" }, "y": { "type": "number" },
          "w": { "type": "number" }, "h": { "type": "number" }
        }
      }
    },
    "confidence": { "type": "string", "enum": ["low", "medium", "high"] },
    "reason_en": { "type": "string" },
    "reason_ar": { "type": "string" }
  }
}
```

Rules: if `same_location_likely` is false, show "This doesn't look like the same place. Please retake from where the first photo was taken." Waste bagged and left on site counts as `partial`.

### 8.4 Voice

- Record with `MediaRecorder` (webm/opus or mp4/aac depending on the browser), max 60 s.
- Server: transcribe with `AI_TRANSCRIBE_MODEL` (language auto-detect), then translate the transcript to English and Arabic with `AI_TEXT_MODEL`.
- Extract optional slots from the transcript with a small strict-JSON call: `{ "still_there": bool|null, "animals_nearby": bool|null, "how_long": "today|days|weeks|unknown", "extra_notes": string }`.
- Delete the audio file after transcription unless the reporter opted in.

### 8.5 Priority rules (deterministic; can only raise the AI's level)

Levels: `low` < `medium` < `high` < `critical`. Start from a base level mapped from the AI's `animal_risk` (low→low, medium→medium, high→high). Then apply floors:

| Rule | Floor |
|---|---|
| `hazardous` in `waste_types` | `critical` |
| (`plastic_bag` or `rope_or_net`) and scene in (`desert_open`, `campsite`, `farm`) | `high` |
| voice slot `animals_nearby` = true and floor already `high` | `critical` |
| `amount` = `large` | at least `medium` |
| `plausibility` != `ok` or `waste_present` = false | `low`, flagged for admin review |

Score (for sorting within a level), 0 to 100: level base (low 10, medium 35, high 60, critical 85) + 3 per extra report merged into the spot (max +15).

Show every applied rule as a reason chip, in English and Arabic. Pure function, no I/O, fully unit tested, including "floors never lower the AI's level".

### 8.6 Plausibility rules (deterministic)

Reject or ask to retake when: capture age > `MAX_CAPTURE_AGE_S`; GPS missing or accuracy > `MAX_GPS_ACCURACY_M`; AI `plausibility` = `screen_or_print` or `too_blurry`. If `not_waste`, accept but set priority `low` and flag for review. User-facing wording must never claim to prove a photo is genuine.

### 8.7 Dedup

Candidate spots: status in (`open`, `claimed`), at least one shared waste type, distance ≤ `DEDUP_RADIUS_M` (PostGIS `ST_DWithin` on geography). If several, take the nearest. Merge: add the report to the spot, increment `report_count`, union the waste types, recompute priority. Stretch: confirm with an AI "same issue" check comparing the two photos.

---

## 9. Data model

### 9.1 Tables (Postgres; write as Supabase migrations with RLS)

```sql
-- Profiles: anonymous reporters and invited responders
create table profiles (
  id uuid primary key references auth.users(id),
  role text not null default 'reporter' check (role in ('reporter','responder','admin')),
  nickname text,
  ui_language text default 'ar',
  points int not null default 0,
  created_at timestamptz not null default now()
);

-- A spot is one physical waste location; many reports can merge into it
create table spots (
  id uuid primary key default gen_random_uuid(),
  location geography(point, 4326) not null,         -- exact; never exposed publicly
  status text not null default 'open'
    check (status in ('open','claimed','pending_review','cleaned','flagged')),
  waste_types text[] not null default '{}',
  amount text,
  animal_risk text,
  priority_level text not null,
  priority_score int not null,
  priority_reasons jsonb not null default '[]',
  report_count int not null default 1,
  first_reported_at timestamptz not null default now(),
  cleaned_at timestamptz,
  kg_removed numeric,
  bags_filled int
);
create index on spots using gist (location);

-- One submission by one person
create table reports (
  id uuid primary key default gen_random_uuid(),
  spot_id uuid references spots(id),
  reporter_id uuid references profiles(id),
  photo_path text not null,                         -- blurred image in private storage
  captured_at timestamptz not null,
  gps_accuracy_m numeric not null,
  location geography(point, 4326) not null,
  channel text not null default 'web' check (channel in ('web','qr','whatsapp')),
  ui_language text,
  voice_language text,
  transcript_original text,
  transcript_en text,
  transcript_ar text,
  keep_voice boolean not null default false,
  use_for_training boolean not null default false,   -- separate opt-in
  created_at timestamptz not null default now()
);

-- Raw AI outputs, kept for evaluation and audit
create table ai_analyses (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references reports(id),
  kind text not null check (kind in ('vision','verify','slots')),
  model text not null,
  prompt_version text not null,
  output jsonb not null,
  latency_ms int,
  input_tokens int,
  output_tokens int,
  created_at timestamptz not null default now()
);

-- Every human confirmation or correction: the training and eval labels
create table label_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references reports(id),
  actor_id uuid references profiles(id),
  actor_role text not null,                          -- reporter | responder | admin
  ai_labels jsonb not null,
  human_labels jsonb not null,
  agreed boolean not null,                           -- human == AI on waste_present and types
  created_at timestamptz not null default now()
);

-- Clean-up attempts on a spot
create table cleanups (
  id uuid primary key default gen_random_uuid(),
  spot_id uuid not null references spots(id),
  responder_id uuid not null references profiles(id),
  after_photo_path text not null,
  ai_verdict text,
  ai_output jsonb,
  human_verdict text check (human_verdict in ('confirmed','disagreed')),
  human_note text,
  kg_removed numeric,
  bags_filled int,
  created_at timestamptz not null default now()
);

-- Every status change
create table audit_events (
  id bigserial primary key,
  spot_id uuid references spots(id),
  actor_id uuid references profiles(id),
  from_status text,
  to_status text,
  evidence_path text,
  note text,
  created_at timestamptz not null default now()
);

-- Public view with rounded coordinates and no personal data
create view public_spots as
select id, status, waste_types, amount, animal_risk, priority_level, report_count,
       round(st_y(location::geometry)::numeric, 3) as lat,
       round(st_x(location::geometry)::numeric, 3) as lng,
       first_reported_at, cleaned_at, kg_removed
from spots where status <> 'flagged';
```

### 9.2 Row-level security (summary)

- Reporters: insert their own reports; read their own reports; read `public_spots`.
- Responders and admins: read `spots` (exact locations), insert `cleanups`, update spot status through server routes only.
- Storage bucket `photos` is private; serve images through short-lived signed URLs; public pages show only blurred images.
- The service role key is used only in server routes.

### 9.3 Spot state machine

```
open ──claim──▶ claimed ──after photo──▶ pending_review
  ▲                                         │
  │      human confirms AI "cleaned" ───────┼──▶ cleaned
  └──── AI partial/not_cleaned, or human disagrees
open/claimed ──admin flag──▶ flagged
```

Points: reporter +10 per confirmed report; +50 when their spot is cleaned; responder +20 per verified clean-up. Badges: "Dune Guardian" (5 reports), "Camel Friend" (first verified clean-up), "Hero of Al Dhafra" (300 points).

---

## 10. API routes

| Method and path | Auth | Purpose |
|---|---|---|
| `POST /api/reports` | anon session | Multipart: blurred image, lat, lng, accuracy, captured_at, ui_language, optional audio. Runs plausibility + vision. Returns analysis, dedup candidate. |
| `POST /api/reports/:id/confirm` | owner | Body: human labels. Writes `label_events`, merges or creates spot, computes priority. |
| `POST /api/voice/transcribe` | anon session | Audio → transcript, language, translations, slots. |
| `GET /api/spots/public?bbox=` | none | Rounded locations from `public_spots`. |
| `GET /api/responder/spots?bbox=` | responder | Exact locations, sorted worklist. |
| `POST /api/spots/:id/claim` | responder | open → claimed |
| `POST /api/spots/:id/cleanups` | responder | After photo, kg, bags. Runs before/after check. |
| `POST /api/cleanups/:id/decision` | responder | confirmed / disagreed (+ note). Applies state machine. |
| `GET /api/insights` | none | Aggregates for the dashboard. |
| `GET /api/export.csv`, `GET /api/export.geojson` | none | Anonymised spot-level export. |
| `POST /api/admin/spots/:id/flag` | admin | Flag a report. |

Rate limit `POST /api/reports` per device/session (`REPORTS_PER_DEVICE_PER_HOUR`).

---

## 11. Data collection, dataset and evaluation

### 11.1 Ground-truth labels from real use

1. The AI suggests labels.
2. The reporter confirms or corrects (one tap).
3. The responder confirms on site during clean-up.
4. Disagreements are flagged; the lowest-confidence cases go to the top of an admin review queue.

Only reports with `use_for_training = true` may be used to train or fine-tune any model. All confirmed labels may be used in aggregate for evaluation metrics.

### 11.2 Offline evaluation dataset (`/eval`)

Target: about 200 to 300 images, built during the hackathon.

| Source | Count | Purpose | Notes |
|---|---|---|---|
| AI-generated desert scenes | 100 to 150 | Cover rare and risky cases: plastic and rope near camels, camp leftovers on dunes, waste in trees and fences, dusk and night, lookalikes that are not waste (tents, dry plants, shadows) | No realistic faces or plates. Every file marked `source: generated`. |
| AI-generated before/after pairs | 20 to 30 pairs | Test the before/after check | Make the "after" by editing (inpainting) the "before" to remove all or part of the waste, so it is the same scene. Label `cleaned` or `partial`. |
| Public litter photo datasets | 50 to 80 | Real-world variety | For example TACO (Trash Annotations in Context). Check each dataset's licence and credit it in `eval/ATTRIBUTION.md`. |
| Own photos (field test) | 30 to 50 | The most honest test | Photograph existing litter only; never place litter outdoors to photograph it. |

Folder layout:

```
/eval
  /images/generated/*.jpg
  /images/public/*.jpg
  /images/own/*.jpg
  /pairs/<pair_id>/before.jpg, after.jpg
  labels.json
  ATTRIBUTION.md
  run_eval.(py|ts)
  results.md
  results.json
```

`labels.json` entry:

```json
{
  "file": "images/generated/gen_0042.jpg",
  "source": "generated",
  "split": "test",
  "waste_present": true,
  "plausibility": "ok",
  "waste_types": ["plastic_bag", "rope_or_net"],
  "amount": "medium",
  "animal_risk": "high",
  "scene": "campsite",
  "lighting": "dusk",
  "expected_min_priority": "high",
  "labeller": "A",
  "notes": "Bags caught on a fence near a camp"
}
```

Pair entry: `{ "pair_id": "p07", "source": "generated", "expected_verdict": "partial", "same_location": true }`.

### 11.3 Evaluation script

- Runs the **exact same prompts, schemas and image preprocessing** as the app (import from `lib/ai`).
- Applies the same priority rules (import from `lib/rules`).
- Metrics, reported **separately for each source** (generated, public, own) and overall, plus by lighting:
  - waste present: accuracy, precision, recall
  - waste types: per-type precision and recall, macro F1
  - amount: accuracy
  - urgent recall: share of items labelled `high` or `critical` that the final priority ranks at least `high`
  - implausible images correctly flagged
  - before/after verdict accuracy
  - latency mean and p95; cost per call (tokens × list price)
- **Label agreement:** a second person labels 30 images; report percent agreement and Cohen's kappa on `waste_present` and the main waste type.
- Writes `results.md` and `results.json` with date, model ids and prompt version.
- **Headline accuracy numbers in the README and pitch must use real images (public + own).** Generated-image results are reported separately and labelled.

### 11.4 Docs to ship

- `docs/datasheet.md`: what was collected, sources, counts, labelling process, consent, splits, known gaps (for example few night photos), licences.
- `docs/model-card.md`: models used and why, intended use, out-of-scope uses, eval results by group, known failure modes, human oversight.
- `docs/privacy.md`: what leaves the phone, what is stored, retention, deletion requests, location rounding.

---

## 12. Responsible AI requirements

| Principle | Requirement |
|---|---|
| Privacy by design | On-device face blur, fail closed. Exact location only for responders; public data rounded to about 100 m. Voice audio deleted after transcription unless opted in. No names required. |
| No accusations | Never identify people or vehicles; prompts forbid it; UI wording says "waste found", never who left it. Photos showing vehicles never appear on public pages. |
| Human in the loop | AI suggests; reporters and responders confirm. A spot closes only after a human confirms the AI's "cleaned" verdict. Responders can override priority. |
| Transparency | Every AI output labelled "AI suggestion" with confidence and reason. Model card public. Demo data and generated images labelled. |
| Fairness | Eval results split by source, lighting and language; weak spots documented, not averaged away. |
| Safety | Hazardous waste triggers "Don't touch, keep away"; never asks users to handle it. |
| Trust and abuse | Live camera only, GPS and time checks, rate limits, admin flagging. API keys server-side only. |
| Consent and control | Separate opt-in for training use; deletion on request (`docs/privacy.md` explains how). |
| Accountability | `audit_events` for every status change; `ai_analyses` stores model id and prompt version for each output. |

---

## 13. Accessibility requirements

- **Languages:** UI in Arabic (default, RTL) and English. Voice notes in any language the transcription model supports, translated to Arabic and English for responders. Extra UI languages (stretch) are machine-translated and labelled as such until a native speaker checks them.
- **Platforms:** works in current Safari (iOS) and Chrome (Android, desktop); installable as a web app; QR entry; WhatsApp (stretch); offline queue (stretch).
- **Design:** WCAG 2.1 AA as the target: contrast at least 4.5:1, tap targets at least 44 x 44 px, focus states, labels for screen readers (including photo boxes: "Box 1: plastic bags"), no information by colour alone (priority shows text and colour), supports text zoom to 200%.
- **Low literacy:** icon-first buttons, three-tap report flow, voice instead of typing.
- **Low bandwidth:** images ≤ 1024 px, lazy-loaded map tiles, skeleton states, clear progress during the AI wait.

---

## 14. Testing

- **Unit (Vitest):** priority floors (including "never lowers"), score, dedup radius boundary and type overlap, location rounding, plausibility rules, state machine transitions, points.
- **End to end (Playwright):** golden path with `DEMO_MODE=true` and a mocked AI client: report → confirm → appears on map → responder claims → after photo → AI cleaned → human confirms → spot cleaned and points awarded. Also: partial clean-up returns spot to open; public endpoint never returns exact coordinates.
- **Live smoke test** (opt-in, needs `AI_API_KEY`): one real vision call and one before/after call.
- **Field test log** (`docs/field-tests.md`): date, place, testers (first names or roles only, with permission), reports, clean-ups, issues found, time per report.

---

## 15. Proof plan (what goes into the submissions)

1. **Field test near home (by 13 Dec):** a mini clean-up with 2+ real people at a real litter site (beach, park or desert edge). Full loop: reports → responder → verified clean-up. Be honest that it is not in Al Dhafra.
2. **Remote reports from Liwa (11 to 19 Dec):** Liwa residents, herders or volunteers use the web link during the festival. Ask the organisers (contact@tatweerhackathon.com), the Environment sponsor Ma Hawa and the academic partner Abu Dhabi University for introductions; also ask friends heading to the festival.
3. **Offline evaluation:** results from section 11.3.

Metrics to report: reports filed and languages used; share with human-confirmed labels; AI accuracy against human labels (by type, language, lighting, source); spots cleaned and verified; median time from report to clean-up; kg removed; opt-in rate for training use.

Demo (2 to 3 min): live report of a waste photo → AI suggestion → confirm → spot on map → responder view → after photo → "partial" with box → second after photo → "cleaned" → human confirms → insights dashboard and export → eval results slide.

---

## 16. Open questions and assumptions (check this week)

- Is waste around Tal Moreeb a real problem today, or do the organised camps already handle it? (Ask a camp operator and a herder.)
- Who collects waste outside the organised camps today (Al Dhafra Municipality, volunteer groups)?
- Which volunteer group, camp operator or local person will report or respond during the pilot?
- Mobile signal at the camp areas (decides whether the offline queue moves from stretch to MVP).
- Has the organisers' Git repository been provided? If not, email contact@tatweerhackathon.com.
- Next phase if the waste problem is not confirmed: irrigation leaks on Liwa farms, using the same engine.

---

## 17. References

Hackathon
- Tatweer Hackathon Edition 2, tracks and challenges: https://tatweerhackathon.com/hackathon
- Schedule and milestones: https://tatweerhackathon.com/schedule
- FAQ: https://tatweerhackathon.com/faq
- Terms (fair play, open source, repository): https://tatweerhackathon.com/terms

Problem evidence
- Eriksen, M., Lusher, A., Nixon, M., Wernery, U. (2021). "The plight of camels eating plastic waste." *Journal of Arid Environments*. Record: https://app.cristin.no/results/show.jsf?id=1897061
- Science News, "Plastic waste forms huge, deadly masses in camel guts": https://www.sciencenews.org/article/camel-eating-plastic-trash-waste-deadly-masses
- The National, "Hundreds of UAE camels have died from eating plastic bags, study shows": https://www.thenationalnews.com/uae/environment/uae-recycling-hundreds-of-uae-camels-have-died-from-eating-plastic-bags-study-shows-1.1117788
- Al Arabiya, "Plastic left by campers in UAE's deserts is killing camels: Vet researcher": https://english.alarabiya.net/News/gulf/2021/04/27/Plastic-left-by-campers-in-UAE-s-deserts-is-killing-dozens-of-camels-Vet-expert
- The National, "Messy campers risk UAE's wildlife with litter, experts warn": https://www.thenationalnews.com/uae/messy-campers-risk-uae-s-wildlife-with-litter-experts-warn-1.955997
- Khaleej Times, young UAE residents cleaning desert camping areas: https://www.khaleejtimes.com/uae/why-young-residents-lifting-heavy-trash-bags-desert-clean

Liwa festival context
- WAM, "Liwa International Festival 2026 welcomes over 700,000 visitors": https://www.wam.ae/en/article/bywhjcw-liwa-international-festival-2026-welcomes-over
- Visit Abu Dhabi, Liwa International Festival (11 Dec 2026 to 2 Jan 2027): https://visitabudhabi.ae/en/campaign/liwa-international-festival-2026
- Khaleej Times, festival returns on 11 December: https://www.khaleejtimes.com/travel/uae-attractions/abu-dhabi-liwa-international-festival-2026-start-official-app
- Aletihad, campers on facilities at Moreeb Dune camps: https://en.aletihad.ae/news/culture/4633711/campers-say-well-organised-moreeb-dune-sites-make-for-comfor

Technical
- MediaPipe Face Detector for web: https://ai.google.dev/edge/mediapipe/solutions/vision/face_detector/web_js
- Supabase docs (Postgres, PostGIS, Storage, Auth, RLS): https://supabase.com/docs
- Next.js docs: https://nextjs.org/docs
- Leaflet: https://leafletjs.com
- TACO litter dataset: http://tacodataset.org (check licence before use)
- WCAG 2.1: https://www.w3.org/TR/WCAG21/
- Datasheets for Datasets (Gebru et al.): https://arxiv.org/abs/1803.09010
- Model Cards for Model Reporting (Mitchell et al.): https://arxiv.org/abs/1810.03993
