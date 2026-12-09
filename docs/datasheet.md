# Datasheet

Two datasets come out of Dhafra EcoWatch. This sheet describes both, following the
"datasheets for datasets" questions. Last updated 9 December 2026.

| | A. Live reports | B. Offline evaluation set |
|---|---|---|
| Where | Production database (Supabase) | `eval/` in this repository |
| What | Photos, locations, human-confirmed labels, clean-ups | Hand-labelled photos and before/after pairs |
| Status | Collecting from the field test (12–13 Dec) and Liwa reports (11–19 Dec) | Harness ready; **no images yet** |
| Public part | Rounded spot-level export (`/api/export.csv`, `/api/export.geojson`) | Everything in the folder (photos must be shareable) |

## A. Live reports

> **Sample data (since 8 Dec).** The demo database also contains generated sample history (`spots.is_demo`, `reports.is_demo`, `cleanups.is_demo`; photos are generated images). Public totals state how many spots are samples, and exports mark them `is_sample = yes`. Sample reports also have a stored AI description, recorded with model `sample-data` (written by the seed script, not produced by a model). Field-test numbers must be computed from real rows only (`is_demo = false`); the offline evaluation set (part B) does not use the database.

**Motivation.** To find where desert waste builds up, prioritise clean-ups by risk to camels,
and measure how well the AI's suggestions match what people on the ground say.

**Composition.** One row per report: blurred photo, exact GPS and accuracy, capture time,
the AI's suggestion and the reporter's confirmed labels (waste present, types, amount),
an optional voice transcript with EN/AR translations, and the "use for training" choice.
A report within 50 m of an open or claimed spot that shares a waste type merges into it. Clean-ups add an after
photo, the AI verdict, the responder's decision and optional kg/bags. The dataset holds no names,
phone numbers or emails. Reporter accounts are anonymous unless a reporter chooses to add an email
to keep their reports across phones; staff sign in with email. Emails live only in the sign-in
system and are never part of any export or the eval set.

**Collection.** People photograph litter that is already there, through the app, with a live
camera (no gallery uploads) and a GPS fix. Faces are blurred on the phone. The field test is
near the team's home, not in Al Dhafra (see `docs/decisions.md`); Liwa reports come from
festival visitors using the public link.

**Labelling.** The labels are the reporter's confirmation or correction of the AI suggestion
(`label_events` keeps both side by side), then the responder's on-site decision. This is
"human-in-the-loop" labelling with an AI prior, so it may lean towards accepting the AI's
suggestion; the evaluation set (B) is labelled without seeing the AI.

**Consent and uses.**
- Using the app means the report is shown (rounded, no photo) on the public map and in the export.
- "Use my photo to improve the AI" is a separate opt-in per report, off by default. Only
  opted-in reports may be used to train or fine-tune a model. None has been trained.
- "Keep my voice" is a separate opt-in, off by default; otherwise audio is never stored.
- All confirmed labels may be used in aggregate for accuracy metrics.

**Known gaps and biases.**
- Small sample during the hackathon; mostly daytime; mostly the team's own area at first.
- Reporters choose what to photograph: visible, accessible litter is over-represented, and
  buried or remote waste is under-represented.
- Liwa festival visitors may skew towards some languages and camp areas.
- Points for reports could encourage low-value reports; duplicates are merged, and reports
  are limited per hour.

**Derived views for staff (since 9 Dec).** Hotspots, "Ask the data" and the AI trust page are
computed from the same data: hotspots and Ask read only the rounded public view (about 100 m, no
photos or text), and the trust page counts real reports only, with each rate shown next to its
count and hidden below 10 cases. None of them stores new data about people; the AI budget ledger
stores only account id, tool, cost and time.

**Distribution and maintenance.** Only the anonymised spot-level export is public. See
`docs/privacy.md` for retention and deletion. Maintained by team Fomy during the pilot.

## B. Offline evaluation set (`eval/`)

**Motivation.** An honest measure of the AI against human labels, separately for real and
generated images, by lighting, and for the before/after check (spec 11.2–11.3).

**Composition (planned).**

| Source | Target | Now |
|---|---|---|
| Own field-test photos of existing litter | 30–50 | 0 |
| Licensed public litter dataset (e.g. TACO), credited in `eval/ATTRIBUTION.md` | 50–80 | 0 |
| AI-generated scenes (only if budget approved), always marked `generated` | optional | 0 |
| Before/after pairs | 10–30 | 0 |

**Labelling.** A person labels each image by eye, **without seeing the AI's answer**, using
the app's own categories (`eval/README.md`). A second person labels 30 images independently to
measure agreement (Cohen's kappa). If no second labeller is found, this sheet will say so.

**Preprocessing.** Faces blurred, resized to at most 1024 px, metadata stripped. A test fails
if any committed photo still has EXIF data.

**Splits.** Every image is `test` by default. Nothing is used for training.

**Licences.** Own photos: MIT with the repository. Public images keep their own licence,
listed in `eval/ATTRIBUTION.md`; images without a compatible licence are not used.
