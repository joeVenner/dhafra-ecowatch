# Privacy

What Dhafra EcoWatch collects, where it goes, who sees it, and how long it is kept.
Written for reporters, responders and reviewers. Last updated 9 December 2026 (pilot).

## In one paragraph

You can report waste without an account, a name or a phone number. Faces in your photo
are blurred **on your phone, before upload**; if blurring fails, nothing is sent. The exact
location is seen only by the clean-up team. Everyone else sees locations rounded to about
100 m, with no photos and no names. A voice note is kept only as text unless you tick "keep
my voice". An AI service (OpenAI) analyses the blurred photo and the voice note.

## What leaves your phone

| Data | When | Sent to | Notes |
|---|---|---|---|
| Blurred photo (JPEG, max 1024 px) | You report waste | Our server, then OpenAI for analysis | Faces blurred on the phone; the original photo never leaves the phone. Number plates are **not** blurred (see limits below). No photo metadata: the app draws the camera frame to a canvas, which carries none. |
| Exact GPS position and accuracy, capture time | You report | Our server | Needed to find the spot and to check the photo is live. |
| Your answers (waste types, amount, "use for training" choice) | You confirm | Our server | |
| Voice note (optional) | You add one | Our server, then OpenAI for transcription and translation | Transcribed in memory. The audio is stored only if you tick "keep my voice to improve the AI". Phone numbers and email addresses are removed from the stored **text**; the audio itself reaches OpenAI as recorded, and a kept recording is stored as recorded. Names are not removed automatically, so please do not say any. |
| An anonymous account id | First report | Supabase (our database host) | Created automatically, linked to this browser only. No email or phone. |
| Optional: your email and a password | You tap "Save my reports" on My account | Supabase | Only if you choose to. Used only to sign you in on another phone; the password is stored hashed by Supabase. We send no emails. Only admins can see your email, in the account list; workers, worker admins and the public never do. Supabase, our sign-in provider, holds it too. Your existing reports and points stay with you. Ask us to delete the account at any time. |
| Responders: invite code and optional nickname | Responder sign-in | Our server | |
| Staff accounts: email, optional name, role, last sign-in time | An admin creates the account | Supabase | Worker admins see workers' names or emails and their workload. Otherwise seen only by admins in the admin panel, which also shows recent role, account and spot changes with the email of the staff member who made them. Reporters without an account appear as "someone without an account". |
| Responders: after photo, GPS, kg and bags (optional) | Clean-up check | Our server, then OpenAI with the before photo | |

Your browser also contacts two other services directly:

- **Google Cloud Storage** downloads the face-detection model (MediaPipe BlazeFace) when you
  open the report screen. Google sees your IP address. No photo is sent.
- **OpenStreetMap** serves the map tiles on the public map and on the staff maps (the
  worklist map and a spot's directions map). OSM sees your IP address and which map area is
  shown, so on a worker's directions map it sees roughly where the worker and the spot are,
  never exact coordinates. Our site sends only its own address as the referrer, not the
  page path.

## Who sees what

| | Public (anyone) | Responders | Team (admin, database) |
|---|---|---|---|
| Location | Rounded to 3 decimals (about 100 m) | Exact | Exact |
| Report photos | Never | Yes (links valid 15 minutes) | Yes |
| Waste type, amount, priority, status, counts | Yes | Yes | Yes |
| Dates | Date only (no time of day) | Date and time | Date and time |
| Voice note text | Never | Yes (machine-translated, labelled) | Yes |
| Who reported or cleaned | Never | No (only "claimed by you / by someone") | Account ids |

Spots that the team flags in the database (for example a photo that should not be there) are
hidden from all public pages, the insights page and the export. Spots the AI marks "needs
review" stay visible, at low priority, until someone checks them.

## Where it is stored

- **Database and photos:** Supabase (PostgreSQL and private storage buckets). Every table has
  row-level security. A signed-in browser can read only its own profile and its own report
  rows; every write and every other read goes through our server. Photos and audio sit in
  **private** buckets and are shown through short-lived signed links.
- **Server:** Vercel, region Mumbai (`bom1`), chosen to sit next to the database.
- **AI:** OpenAI API. Under OpenAI's API data policy, API inputs are not used to train
  OpenAI's models unless the customer opts in (we have not). Check OpenAI's current
  policy for its own retention period.

## How long it is kept

This is a pilot that runs until the end of the hackathon (19 December 2026).

- Reports, photos, clean-ups and transcripts are kept for the pilot and its evaluation.
  **There is no automatic deletion yet.** After the pilot, the team will delete or anonymise
  report photos, exact locations and kept voice recordings, and keep only the rounded public
  data and the human-confirmed labels.
- Voice recordings without the "keep my voice" opt-in are never stored.
- "Plan my run" uses the worker's position once, for that answer only; it is never stored. The
  AI briefing is sent only priorities, waste types, amounts, risk to animals, hazard flags,
  distances and counts: no coordinates, ids, photos or words people wrote.
- "Ask the data" (staff only) sends the typed question to the AI provider to be mapped to a
  fixed query, and nothing else: the answer is counted by our server from rounded locations.
  The question is never stored or logged by us. Staff are asked not to type names or other
  personal details; the AI's output can only be one of a fixed set of queries.
- Hotspot prevention drafts send the AI only counts, shares and waste types for one place: no
  coordinates, ids or words people wrote.
- "Suggest a worker" (worker admins and admins) sends the AI the spot's waste types, amount,
  priority, hazard flag, report count and age, and up to 8 workers as labels W1–W8 with their
  counts of spots (cleaning now, waiting, cleaned today, this week): no names, emails, ids or
  places. The suggestion is not stored.
- The AI budget ledger (`ai_spend_events`) stores, per call of the newer AI tools, the staff
  account id, the tool name, the cost and the time: no prompt, answer or location. It exists to
  cap spending and per-person use; the account link is removed if the account is deleted, and
  the ledger is deleted with the other pilot data after the pilot.
- Your choice "use my photo to improve the AI" is stored per report. Only reports with this
  choice may be used to train or fine-tune a model (none has been trained). All confirmed
  labels may be used in aggregate to measure accuracy.

## Deleting your data

Your reports are linked to an anonymous account in your browser, so we cannot match them to
you by name. To ask for deletion, contact the team **privately** through the Tatweer Hackathon
organisers (contact@tatweerhackathon.com) with the approximate date, time and place of your
report; we delete matching reports, photos and transcripts. Please do not post the place or
time of a report in a public GitHub issue.
Clearing your browser storage disconnects you from past reports but does not delete them.

## Known limits (stated honestly)

- **Number plates are not blurred.** They cannot be detected reliably in the browser. The AI is
  told never to read or describe plates, people or vehicles, and report photos are never shown
  publicly. (Check-in 1 said plates would be blurred; that was corrected at Check-in 2.)
- **The face detector can miss faces** that are small, far away or in profile. The app scans
  the whole frame and four overlapping tiles to reduce this, but cannot guarantee it.
- **Blurring happens on the phone.** A modified app could upload an unblurred photo; the server
  cannot check. The official app always blurs and fails closed.
- **Rounded is not anonymous.** At about 100 m a public spot can still be recognised by someone
  who knows the area. Public data never says who reported it.
- **No per-IP rate limit.** Festival visitors often share one mobile IP. Abuse is bounded by
  per-account limits, Supabase's per-IP limit on new anonymous accounts and a global daily cap
  on AI calls.

See `docs/decisions.md` for the reasoning behind each choice.
