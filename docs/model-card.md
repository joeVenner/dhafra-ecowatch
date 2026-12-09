# Model card

Dhafra EcoWatch uses general-purpose AI models through the OpenAI API. We do not train or
fine-tune any model. This card covers how the models are used, how they are checked, and
where they are known to fail. Last updated 8 December 2026.

## Models and tasks

| Task | Model (env variable) | Input | Output (strict JSON schema) |
|---|---|---|---|
| Analyse a report photo | `gpt-5.4-mini`, reasoning low (`AI_VISION_MODEL`) | One blurred photo, max 1024 px | Waste present, plausibility, waste types, amount, hazard, animal risk, scene, lighting, boxes, confidence, short reason in EN and AR |
| Before/after clean-up check | `gpt-5.4-mini` (`AI_VISION_MODEL`) | Before photo, after photo, reported waste types | Verdict (cleaned / partial / not cleaned), same place likely, boxes around remaining waste, confidence, reason |
| Transcribe a voice note | `gpt-4o-transcribe` (`AI_TRANSCRIBE_MODEL`) | Audio: the app stops recording at 60 s; the server accepts up to 5 MB | Text and detected language |
| Translate a voice note | `gpt-5.4-nano`, reasoning low (`AI_TEXT_MODEL`) | Transcript | English and Arabic translations |

**Why these models:** chosen by a spike on 7 December (`scripts/spike-models.mts`). Four
candidates got the app's exact prompt and schema on two public photos. All four were correct on
both; `gpt-5.4-mini` was the fastest (4.0 s) and its boxes matched the largest model's.
`gpt-4.1-mini` drew boxes that looked invented. Two photos is a smoke test, not an evaluation;
see below.

All prompts and schemas live in `lib/ai/prompts.ts` and `lib/ai/schemas.ts` (prompt version
`2026-12-07.1`), shared by the app and the evaluation script. Every call has a 30 s timeout and
one retry, and every response is validated again with Zod. The app never parses free text.

## Intended use

- Suggest labels for a litter photo so a reporter can confirm or correct them with one tap.
- Help rank spots for clean-up (with fixed rules in `lib/rules/priority.ts`, not the AI alone).
- Help a responder check a clean-up, as a second opinion a person confirms.
- Let reporters speak in any language and responders read the note in Arabic or English.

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
- **Prompt injection:** a voice note could contain instructions. The transcript is sent as
  marked, untrusted data and the output is schema-checked, so the worst case is a misleading
  note, shown as text.

## Cost and limits

Each report, after photo or voice note reserves one AI attempt from the reporter's hourly
limit (`REPORTS_PER_DEVICE_PER_HOUR`, default 10). A global daily cap (`AI_DAILY_CALL_CAP`,
default 500) stops all paid calls when reached; the app then says the AI is unavailable.
`DEMO_MODE=true` replaces every model with fixed answers, for demos and tests.
