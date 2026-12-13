# Dhafra EcoWatch

**From a one-minute report to a verified clean-up, and data that prevents the next one.**

Tatweer Hackathon Edition 2, Track 1: Environment. Team Fomy.

Plastic left at desert camps can kill the camels that graze there. About 1% of camel deaths in the UAE are estimated to come from swallowed plastic, mostly plastic bags ([Eriksen et al., 2021](https://doi.org/10.1016/j.jaridenv.2020.104374)); Al Dhafra has 122,977 camels (ADAFSA, 2024). Dhafra EcoWatch lets anyone report waste with a live photo in under a minute, lets an invited responder clean it up and verify it with a before/after photo, and turns every confirmed report into data on where waste builds up.

## How it works

1. **Report.** Open the link, take a live photo. Faces are blurred on the phone before upload. The AI suggests the waste type, amount and risk to animals; you confirm or correct with one tap. Optional voice note in any language.
2. **Respond.** Responders sign in with an invite code, see a worklist sorted by risk next to a map, open a spot to see its reports, photos and the AI description, claim it and get directions in the app.
3. **Verify.** After cleaning, the responder takes an after photo at the spot. The AI compares before and after; a person confirms. "Partly cleaned" keeps the spot open.
4. **Learn.** A public map (locations rounded to about 100 m), an insights page and an anonymised CSV/GeoJSON export.

Arabic (right to left, default) and English. No account, name or phone number needed to report.

## Roadmap and status

Build phase: 1 to 19 December 2026. Status on 9 December.

| Milestone | Date | Status |
|---|---|---|
| Report flow on a phone: camera, on-device face blur, GPS, AI suggestion, confirm, duplicate merge | 9 Dec | Done, live |
| Responder sign-in, worklist, claim and release | 10 Dec | Done, live |
| After photo, before/after AI check, human decision, points, audit trail | 11 Dec | Done, live |
| Public map, insights page, CSV/GeoJSON export | 11 Dec | Done, live |
| Voice note: record, transcribe, translate | 14 Dec | Done, live |
| Landing page, onboarding, staff sign-in, one console for worker, worker admin and admin, optional reporter accounts | 11 Dec | Done, live |
| AI trust page (`/ai`): live accuracy figures from real reports only | 9 Dec | Done, live |
| AI tools for staff, on a daily dollar budget: crew mission planner with AI briefing, hotspots with AI prevention drafts, "Ask the data" | 15–18 Dec | Done early (9 Dec), live |
| End-to-end tests of the whole loop | 11 Dec | Done (38 scenarios, local database, demo AI) |
| **Check-in 2:** roadmap, live link, short video | 10 Dec | Done (submitted 9 Dec) |
| Dry run on the live app with the real AI (one person, all roles): full loop verified | 13 Dec | Done (`docs/field-tests.md`) |
| **Field test #1** with 2+ real people, at least one verified clean-up | 14 Dec | Planned (near home, not in Al Dhafra; plan in `docs/field-tests.md`) |
| **Milestone 3:** core tested with real people | 15 Dec | Planned |
| Liwa remote reports via the public link | 11–19 Dec | Planned |
| Offline AI evaluation on real photos | 15–18 Dec | Harness done; labelled set to build (no results yet) |
| Final submission: MVP, proof, demo video | 19 Dec | Planned |

Cut: the in-app voice assistant and review triage (planned as AI tools) were dropped to keep the
field-test build small and stable.

## How AI is used

Every AI output is a suggestion with a person in the loop, checked against a strict schema.
Details and known failure modes: `docs/model-card.md`.

- **Reporters:** the AI suggests waste type, amount and risk to animals from the photo; the reporter confirms or corrects it.
- **Workers:** a before/after check of each clean-up, confirmed by a person; "Plan my run" orders stops with fixed rules and adds a short AI briefing.
- **Worker admins:** "Suggest a worker" picks who should take a spot from anonymised load counts; a person saves the choice.
- **Supervisors and admins:** hotspots ("patterns so far", counted in plain code) with AI-drafted prevention messages in Arabic and English that staff copy and edit; nothing is sent.
- **All staff:** "Ask the data": the AI only reads the question; the app counts and writes the answer.
- **Everyone:** `/ai` shows how often people accepted the AI's suggestions, from real reports only.

**Navigation.** Public pages share one bar (a bottom tab bar on phones): Home, Map, Report, Insights, My account. Staff work in one console, `/console`, whose menu shows only what their role may open: Overview, My work, Review, Assign, Team, Accounts, Activity, Hotspots, Analytics.

**Sample data.** The demo database also holds generated sample history (`npm run seed:demo`, removable with `-- --remove`). Every sample spot is marked: pages that show totals say how many are samples, and downloads carry `is_sample`. Field-test results must be counted from real rows only (`is_demo = false`).

**Test accounts.** For field tests the sign-in page shows shared worker, worker admin and admin logins (from the `DEMO_LOGINS` environment variable, set with `npm run demo-logins`). Anyone with the link can use them; run the script again and redeploy to change the passwords.

**Roles.** Anyone can report without an account. Reporters may create an optional account to keep their points on another phone. Staff sign in: a **worker** cleans spots, a **worker admin** assigns and spreads the work (seeing who is free or busy) and reviews clean-ups, an **admin** monitors everything and manages staff accounts; only workers clean. Each role has its own panel; every action is checked on the server and audited.

The AI tools for staff were brought forward and finished on 9 December, so the field test (14 December) uses the build that will be submitted. The app is frozen for the field test on 11 December evening; after that only fixes for problems found in testing.

Not in the MVP: WhatsApp reporting, phone-call or in-app voice assistant, offline queue, QR codes, badges. These are on the roadmap: `docs/roadmap.md`.

## Run locally

Requires Node.js 22 and a Supabase project (or Docker for a local one).

```bash
npm install
cp .env.example .env.local   # fill in your own keys
npm run dev
```

`DEMO_MODE=true` replaces the AI with fixed example answers: no AI key or cost needed.

## Test

```bash
npm run lint
npm run typecheck
npm test              # unit tests (Vitest)
npm run test:e2e      # end-to-end (Playwright): needs Docker and `npx supabase start`
npm run eval          # offline AI evaluation, see eval/README.md
```

The end-to-end suite only ever runs against a local database and refuses any other. `SCREENSHOTS=1 npm run test:e2e -- screenshots` seeds sample data locally and refreshes the proof screenshots in `docs/screenshots/` (English and Arabic, phone size).

## Documentation

- `docs/spec.md`: full specification
- `docs/decisions.md`: decisions taken during the build, and why
- `docs/privacy.md`: what is collected, who sees it, how long it is kept
- `docs/model-card.md`: AI models, intended use, human oversight, known failure modes, cost limits
- `docs/datasheet.md`: the live and evaluation datasets
- `docs/field-tests.md`: field test log
- `docs/roadmap.md`: what we would build next (call-to-report voice agent, WhatsApp, predictive hotspots, and more)
- `eval/README.md`: how the AI is evaluated
- `CHANGELOG.md`: what changed

## Stack

Next.js 16 (App Router) and React 19, TypeScript, Tailwind CSS 4, Supabase (PostgreSQL with PostGIS, auth, private storage), OpenAI API, MediaPipe face detection in the browser, Leaflet with OpenStreetMap, Vitest and Playwright. Hosted on Vercel.

## Contact

Questions or problems: open an issue on this repository. Data deletion requests: contact team Fomy **privately** through the Tatweer Hackathon organisers (contact@tatweerhackathon.com), not in a public issue (see `docs/privacy.md`).

## Licence

MIT. See `LICENSE`. Third-party image credits for the evaluation set: `eval/ATTRIBUTION.md`.
