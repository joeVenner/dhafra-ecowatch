# Model card

Dhafra EcoWatch uses general-purpose AI models through the OpenAI API. We do not train or
fine-tune any model. This card covers how the models are used, how they are checked, and
where they are known to fail. Last updated 9 December 2026.

## Models and tasks

| Task | Model (env variable) | Input | Output (strict JSON schema) |
|---|---|---|---|
| Analyse a report photo | `gpt-5.4-mini`, reasoning low (`AI_VISION_MODEL`) | One blurred photo, max 1024 px | Waste present, plausibility, waste types, amount, hazard, animal risk, scene, lighting, boxes, confidence, short reason in EN and AR |
| Before/after clean-up check | `gpt-5.4-mini` (`AI_VISION_MODEL`) | Before photo, after photo, reported waste types | Verdict (cleaned / partial / not cleaned), same place likely, boxes around remaining waste, confidence, reason |
| Transcribe a voice note | `gpt-4o-transcribe` (`AI_TRANSCRIBE_MODEL`) | Audio: the app stops recording at 60 s; the server accepts up to 5 MB | Text and detected language |
| Translate a voice note | `gpt-5.4-nano`, reasoning low (`AI_TEXT_MODEL`) | Transcript | English and Arabic translations |
| Crew briefing for a planned run (staff) | `AI_TEXT_MODEL` | Priorities, waste types, amounts, animal risk, hazard flags, distances and counts for up to 8 stops | A short summary and per-stop notes in EN and AR |
| Prevention drafts for a hotspot (supervisors, admins) | `AI_TEXT_MODEL` | Counts, shares and up to 3 waste types for one place | A sign, a message for visitors and the reasoning, in EN and AR |
| Suggest a worker for a spot (worker admins, admins) | `AI_TEXT_MODEL` | Spot waste types, amount, priority, hazard, reports, days waiting; up to 8 workers as W1–W8 with load counts | One label W1–W8 and a reason under 160 characters in EN and AR |
| "Ask the data" (staff) | `AI_TEXT_MODEL` | The staff member's typed question (max 200 characters) | One of 7 fixed query types plus optional period (1–365 days), waste type and animal risk; **no text** |

The staff tools (added 9 December) never see coordinates, ids, photos or words reporters
wrote, except that "Ask the data" sees the staff member's own question. Their routes are
staff-only and their answers are not stored.

**Why these models:** chosen by a spike on 7 December (`scripts/spike-models.mts`). Four
candidates got the app's exact prompt and schema on two public photos. All four were correct on
both; `gpt-5.4-mini` was the fastest (4.0 s) and its boxes matched the largest model's.
`gpt-4.1-mini` drew boxes that looked invented. Two photos is a smoke test, not an evaluation;
see below.

All prompts and schemas live in `lib/ai/prompts.ts` and `lib/ai/schemas.ts` (prompt version
`2026-12-07.1`), shared by the app and the evaluation script. Every call has a 30 s timeout,
and every response is validated again with Zod. Report, clean-up and voice calls retry once; the
staff tools cap the output tokens and never retry, so their budget reservation is a true worst
case. The app never parses free text.

## Intended use

- Suggest labels for a litter photo so a reporter can confirm or correct them with one tap.
- Help rank spots for clean-up (with fixed rules in `lib/rules/priority.ts`, not the AI alone).
- Help a responder check a clean-up, as a second opinion a person confirms.
- Let reporters speak in any language and responders read the note in Arabic or English.
- Give a crew a short, readable briefing for a run the app has already planned with fixed rules
  (order, bags, crew size, kit and safety steps are all plain code; the AI only summarises).
- Draft prevention messages that staff copy, check and edit before using anywhere.
- Read a staff question so the app can count the answer.
- Suggest which worker should take a spot, among workers already ordered by fixed load rules.

## Out of scope

- Identifying, describing or counting people, vehicles or number plates (the prompts forbid it).
- Any decision without a person: no spot closes, and no label is stored as ground truth, unless
  a person confirms it.
- Judging whether someone littered, or any enforcement use.
- Medical, veterinary or chemical hazard assessment. A hazard suggestion only triggers a
  "do not touch" safety screen and raises priority.

## Human oversight

1. **Reporter** confirms or corrects every AI label before it counts. The confirmation is the label.
2. **Priority** comes from fixed, unit-tested rules over the confirmed labels, with reasons shown.
3. **Responder** must take the after photo within about 150 m of the spot. A spot closes only if
   the AI said "cleaned" **and** the responder confirms. The database re-checks this.
4. Photos of screens and blurry photos are refused with a "retake" request (nothing is stored).
   If the AI says "not waste" but the reporter says there is waste, the person wins. When the AI
   marked the photo implausible ("not waste", which in practice it does together with "no
   waste"), the spot is created at low priority and marked `needs_review`; otherwise it gets
   normal priority from the confirmed labels. Low-confidence "cleaned" verdicts are
   closed but also marked `needs_review`.
5. Every status change is written to an audit table with the actor and evidence.
6. **Staff tools only advise.** The mission plan (stops, order, bags, crew, kit, safety steps)
   is computed by tested rules; the AI's notes are labelled "AI note" and dropped if they contain
   links or phone numbers or name a stop that is not in the plan. Prevention drafts are never sent
   or published by the app: staff copy and edit them, and drafts with links, emails or phone
   numbers (in any digits) are discarded. A worker suggestion only fills the picker: a person
   presses Save, and a suggestion naming a label outside the list or carrying a link or phone
   number is dropped. "Ask the data" shows how it understood the question as
   tags, and every number and sentence in the answer is written by the app.

## Evaluation

- **Offline evaluation:** the harness is built and tested (`eval/`, spec 11.3): metrics by
  source and lighting, before/after accuracy, latency, cost, and label agreement. **No results
  yet:** the labelled set is being built from field-test photos and a licensed public dataset.
  Results will be added here, with headline numbers from real photos only.
- **Live use:** every reporter confirmation and correction is stored (`label_events`). The public
  page `/ai` shows live totals from real reports only (sample data and the demo mock are
  excluded in the query): photos analysed and typical answer time, suggestions accepted without
  change, kept/removed/added per waste type, repeated corrections, confidence, and clean-up
  checks the worker or an admin agreed with. A rate appears only from 10 real cases, always with its count.
  "Accepted without change" leans towards agreement because reporters see the suggestion
  first; it measures usefulness, not accuracy. Accuracy comes from the offline evaluation.

## Known and likely failure modes

- **Boxes:** box positions were judged by agreement between models, not by eye. They may be
  approximate; the labels matter more than the boxes.
- **Night and dusk** photos, very small or distant litter, and litter half-buried in sand are
  likely to be missed or under-counted (to be measured; there are few night photos so far).
- **Lookalikes:** tents, dry plants, shadows and camel dung may be taken for waste, or the reverse.
- **Before/after:** a different angle or light can look like a different place; a moved bag can
  look "cleaned". The 150 m distance check and the person's confirmation guard against this.
- **Voice:** transcription is tested only with the mock in automated tests. Accuracy for Gulf
  Arabic, Urdu, Hindi and other languages spoken at the festival is not yet measured.
  Translations can be wrong; responders see them labelled "machine-translated".
- **Staff tools:** a briefing or prevention draft can be generic, repeat a fact in an odd way,
  or (rarely) state something not in the facts; staff see them labelled as AI and the guards
  above remove links and numbers to call. "Ask the data" can misread a question and count the
  wrong thing; the "Understood as" tags let the person check before relying on it. Questions
  about people or exact places map to "can't answer". A worker suggestion can favour someone
  for a weak reason; the load numbers are shown beside it so the person deciding can check.
- **Prompt injection:** a voice note could contain instructions. The transcript is sent as
  marked, untrusted data and the output is schema-checked, so the worst case is a misleading
  note, shown as text.

## Cost and limits

Each report, after photo or voice note reserves one AI attempt from the reporter's hourly
limit (`REPORTS_PER_DEVICE_PER_HOUR`, default 10). A global daily cap (`AI_DAILY_CALL_CAP`,
default 500) stops all paid calls when reached; the app then says the AI is unavailable.

The staff tools share a daily dollar budget (`AI_DAILY_BUDGET_USD`, default 10) with a share
per person (`AI_TOOL_DAILY_USD_PER_USER`, default 2) and an hourly call limit per person
(`AI_TOOL_CALLS_PER_USER_PER_HOUR`, default 20). Each call reserves its worst-case cost in the
database before it runs and settles the real cost afterwards (`ai_spend_events`, no prompts or
answers stored). When the budget is reached the tools say so and the rest of the app keeps
working.

`DEMO_MODE=true` replaces every model with fixed answers, for demos and tests.
