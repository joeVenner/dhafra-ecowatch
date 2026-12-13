# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Field test log: 13 December dry run on the live app with the real AI, from report to a verified clean-up, including the after-photo check catching a bag left behind.
- Field test plan (`docs/field-tests.md`): three roles (camper, crew, dispatcher) and four scenarios, from report to verified clean-up and the data afterwards.
- Roadmap (`docs/roadmap.md`): ten next steps after the hackathon, from a call-to-report voice agent and WhatsApp reporting to predictive hotspots, herder alerts and open data for partners.
- Smarter Assign page for worker admins: "Team right now" shows every worker as free, with spots waiting or cleaning now, with how many they cleaned today (since midnight UAE time) and this week and a load bar; the worker picker lists the least busy first and says what each is doing. "Suggest a worker" asks the AI which worker should take a spot, with a one-line reason in Arabic and English; it only sees counts and labels W1–W8 (no names, emails, ids or places), "Use this worker" only fills the picker and a person still presses Save. On the daily AI budget.
- Test accounts on the sign-in page: a worker, a worker admin and an admin login, shown in full with a one-tap "Try as" button, so testers can try each role. The logins come from the `DEMO_LOGINS` environment variable, written by `npm run demo-logins` (re-running it changes all three passwords). No password is in the code. Test accounts cannot add accounts or change real ones, see other people's emails masked, and the sign-in page is kept out of search engines.
- Every console page now says what it is for, under its title.
- "Ask the data" for staff (top of Analytics): type a question in Arabic or English. The AI only maps it to one of seven fixed queries (spots reported, cleaned, still open, most common waste, busiest days, hotspots, or "can't answer"), with optional period, waste type and animal-risk filters; the app counts the answer from rounded data and writes every word shown, including how the question was understood. Questions are not stored; each one is on the daily AI budget.
- Accounts page reworked: counts per role, disabled and not-yet-signed-in at the top; search by email or name; role and status filters; "Add staff member" folds away until needed; shorter rows with your own account first and disabled accounts last.
- Hotspots for supervisors and admins (`/console/hotspots`): places with 5 or more spots within about 1.5 km of each other, with reports, open spots, litter that came back after a clean-up, high risk to animals, weekend share and waste mix, plus spots by weekday and the most common waste. Counted in plain code from rounded locations and labelled "so far", not a prediction. On request the AI drafts a sign and a message for visitors in Arabic and English, to copy and edit; nothing is sent.
- "Plan my run" for workers: the most urgent spots they can take within 30 km, in order (urgent first, then nearest-next), with bags, crew size, kit, fixed safety steps written by people and Google Maps links of up to four stops each (the phone limit). A short AI briefing in Arabic and English is added when the daily AI budget allows; the plan works without it.
- A daily dollar budget for the newer AI tools (`AI_DAILY_BUDGET_USD`, default $10) with a per-person hourly limit and daily share. Each call reserves its worst-case cost in Postgres before it runs and records its real cost after, so parallel calls cannot overspend. Reporting and clean-up checks keep their own call cap and are never blocked by it.
- "How our AI is doing" (`/ai`): live totals from real reports only, including suggestions accepted without change, what people kept, removed or added per waste type, repeated corrections, how sure the AI was and clean-up checks people agreed with. A rate appears only from 10 real cases, with its count.
- Landing page "AI at work": what the AI does at each step, one real answer from the production model on an example photo with its boxes, and live totals.

### Changed
- Roles: only workers clean. Worker admins (assign and spread the work) and admins (monitor and manage) no longer see "My work"; the overview's main card now opens Team for worker admins and Activity for admins. Only workers are listed and offered on the Assign page.
- Dropdowns redesigned everywhere: no browser styling, one drawn chevron at the end (left in Arabic), the same height as text fields, a hover state and a clear focus ring.
- Landing: the camel picture now fills the height of the facts beside it; "AI at work" is about a third shorter (steps as two columns of short cards, live totals under the example photo); "How it works" shows each illustration whole on its own cream background instead of cropping it.
- Accounts page: one summary card (total, a labelled role bar, not-signed-in and disabled counts), search and filters on one line, and one-line account rows in a single list.
- Assign page: compact cards in two columns on wide screens, each saying "Assigned" or "Not assigned" in words, with the worker picker and Save on one line; a count of spots still without a worker. On phones the picker no longer pushes Save off the card.
- Landing facts: "Up to 64 kg" is now the headline on the camel picture; the other facts are cards, with a 100-dot picture for "About 1%" and a bar for Al Dhafra's share of Abu Dhabi's camels (no new figures).
- Sample data is now disclosed by a small (i) beside the totals (map, insights, console overview, hotspots, "Ask the data", sample spot pages) instead of a yellow banner or badge. The note opens on hover, keyboard focus or tap and is read by screen readers. Sample AI descriptions keep their "Sample description" title. Proof screenshots no longer show the Next.js development badge.
- Proof refreshed for the staff AI tools: model card (tasks, oversight, failure modes, dollar budget), README (status on 9 December, "How AI is used"), datasheet and privacy notes, and 38 screenshots in English and Arabic, now including `/ai`, Hotspots, a prevention draft, a mission plan and an "Ask the data" answer.

## [0.3.0] - 2026-12-09

Tagged `field-test-3`.

### Added
- Landing page: full-width hero, an animated caravan of three camels with jointed legs, and a "Why it matters" section with five published facts, each linked to its source.
- A "Pause animation" button on the landing page stops the drifting hero and the caravan, and is remembered on the browser.
- "Spots to clean" shows the list next to an interactive map; selecting a card or a marker highlights the spot on both, and phones switch between List and Map.
- A page for each spot (`/console/work/[spotId]`): every report's photo with the AI's boxes, the stored AI description next to what the reporter confirmed, directions inside the app (map, distance, compass direction, coordinates to copy), clean-ups and the status history, with claim, photo proof and release in the same place.
- `GET /api/work/spots/[id]` for workers: exact location, reports, clean-ups and history, never who reported and never cached.
- Sample reports carry an AI description (title, reason, waste types) and a photo that matches their waste type; their model is recorded as `sample-data` so they never count as real AI output.

### Removed
- The old walking-camel strip and the small hero image.

### Changed
- New shared controls: one button style in sizes small, normal and large (44 px tall on touch screens), quieter navigation (underline for the current page), plain stroke icons.
- Every emoji and symbol glyph is replaced by an SVG icon; a test fails if one comes back. Hazards use a warning-octagon icon; map markers use the same priority icons as the badges.
- The staff console has a way back to the public site on every screen size.
- Spot cards no longer open Google Maps directly: "Details" opens the spot's page, where Google Maps is a secondary option.

### Fixed
- Insights and the public map show new numbers within about a minute (the CDN kept them for up to 15 minutes).
- Clean-ups recorded on sample spots are marked as sample data, so removing the samples also removes them and their photos.
- The camels' hooves no longer slide on the sand at common screen widths, and their legs bend correctly in Safari.
- Pages with an id in the address (a spot's page) open instantly: the console menu no longer blocks them while reading the address.
- A button bar fixed to the bottom of a phone screen is no longer pinned inside the page's entry animation.
- Sample follow-up reports are spread over the hours after the first one instead of all landing on the same minute.
- Landing facts match their source word for word in meaning (plastic bags, not rope; the 300 camels were examined by a Dubai laboratory), and the source links are 44 px tall with a visible new-tab mark.

## [0.2.0] - 2026-12-08

Tagged `field-test-2`.

### Added
- One navigation bar for public pages, with a bottom tab bar on phones (Home, Map, Report, Insights, My account).
- Staff console at `/console` with a menu that depends on the role: Overview (headline numbers, 14-day reports vs clean-ups chart, what needs you), My work, Review, Assign, Team, Accounts, Activity, Analytics.
- Generated illustrations (hero, onboarding cards, empty states, console header) and a walking camel; all motion stops for people who ask for reduced motion.
- `npm run seed:demo`: sample reporters, workers and six weeks of history, every row marked as sample data and removable with `--remove`; refuses any non-local database unless its host is named.
- Sample spots are labelled on the map, insights and console, and exports have an `is_sample` column.

### Changed
- `/admin`, `/supervise` and `/work` now open the matching console section.
- Sign-out for reporter accounts moved to My account.

### Fixed
- A worker who joins with the invite code is recognised at once (the console no longer asks them to sign in).

### Security
- Real reports never merge into sample spots, so removing sample data cannot touch real reports or clean-ups; removal stops if real data is attached.

## [0.1.0] - 2026-12-08

Tagged `field-test-1`: the version frozen for the first field test (12–13 Dec). Proof screenshots of every page and panel in English and Arabic are in `docs/screenshots/`.

### Added

- Report waste with a live photo: camera, GPS and capture time, with faces blurred on the phone before upload (fails closed).
- AI suggestion of waste type, amount, hazard and risk to animals with boxes and a reason, which the reporter confirms or corrects with one tap.
- Safety screen for hazardous waste, and priority rules that rank spots by risk to animals, hazard and repeat reports.
- Duplicate merge: a new report within 50 m of a matching open spot joins it.
- Arabic (right to left, default) and English interface.
- Demo mode with fixed AI answers, for demos and tests without an AI key.
- Responder sign-in with an invite code, a worklist sorted by priority with photos, distance and directions, and claim/release.
- Clean-up check: after photo at the spot, AI before/after comparison, and a human decision; "partly cleaned" keeps the spot open.
- Points for reporters and responders, and an audit trail of every status change.
- Staff sign-in (email + password) with a panel per role: worker, worker admin and admin.
- Admin panel: live totals, staff accounts (create with a temporary password, change role, disable/enable) and recent activity. You cannot change your own account or remove the last active admin; every change is audited.
- Worker admin panel: review queue (AI unsure, doubtful clean-ups, hidden spots) with approve, hide, show again and reopen; assign spots to workers; team workload. Every action is audited.
- Worker panel: spots assigned to me come right after my claims, marked "Assigned to you", and a "My numbers" block shows verified clean-ups, kg, bags, points and current assignments. The invite-code page links to it.
- Landing page: hand-drawn desert hero with "Report waste" first, live impact tiles, how it works, features, open data downloads and a staff entry; a skippable three-card introduction on the first visit (never on the report screen).
- Optional reporter account: "Save my reports" on My account turns the anonymous session into an email + password account in place (same reports and points), to sign in on another phone. No email confirmation.
- Public map with locations rounded to about 100 m.
- Insights page: open and cleaned spots, waste types, reports by day and hour, time to clean-up, kg removed, hotspots, languages and channels.
- Public anonymised export as CSV and GeoJSON.
- "Your reports" and points on the home screen for returning reporters.
- Optional voice note in any language, transcribed and translated to Arabic and English for responders.
- End-to-end tests of the full loop against a local database.
- Offline AI evaluation harness with metrics by source and lighting, before/after accuracy and label agreement.
- Documentation: privacy, model card, datasheet, field-test log and decisions log.

### Changed

- Public map, insights and export share one cached data source (`PUBLIC_CACHE_SECONDS`).
- Face detection scans the full frame plus four overlapping tiles, and frees memory after each photo.

### Fixed

- One browser no longer creates two anonymous accounts when two requests start at once.
- The saved language now applies before the first paint, without a flash of the wrong language.
- The report flow survives double taps, camera restarts and stale GPS fixes.

### Security

- Every paid AI call counts against per-user hourly and global daily limits, reserved atomically.
- Rate limits and a minimum code length protect responder invite codes from guessing.
- Points cannot be farmed by cleaning your own reports, and each point award is limited to 0–100 in the database.
- Public data never includes spot ids, people, photos or exact locations; public dates are cut to the day.
- Voice notes: audio type is checked by content, phone numbers and emails are removed, and attempts per report are capped.
- Row-level security denies the browser direct database access; photos and audio are in private buckets.
