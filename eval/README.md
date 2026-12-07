# Offline evaluation

How well does the AI label desert waste photos, and judge before/after clean-up pairs?
`run_eval.ts` runs the app's **exact** prompts, JSON schemas, retries and priority rules
(imported from `lib/ai` and `lib/rules`) over a hand-labelled set and writes
`results.md` and `results.json` (spec section 11).

## Status (8 Dec 2026)

- Harness, metrics and report: done and unit-tested (`tests/eval`), including Cohen's kappa.
- Labelled set: **empty**. No results yet. Labels must come from a person looking at each
  image, so the set is built from the field-test photos and a licensed public dataset.
- No AI-generated images are used so far (no paid image generation).

## Run it

```bash
npm run eval                      # real model: uses AI_API_KEY and AI_VISION_MODEL from .env.local
EVAL_LIMIT=5 npm run eval         # first 5 images and pairs only: check cost before a full run
EVAL_DEMO=true npm run eval       # mock AI: proves the harness; writes results.demo.* (not real results)
```

For the cost line, set `EVAL_PRICE_INPUT_PER_MTOK` and `EVAL_PRICE_OUTPUT_PER_MTOK`
(USD per million tokens, from the provider's current price list).

One image is one vision call; one pair is one call with two images. Calls run one at a time.

## Build the set

### 1. Images

| Folder | What | Target |
|---|---|---|
| `images/own/` | Field-test photos of **existing** litter (never place litter to photograph it) | 30–50 |
| `images/public/` | A licensed public litter dataset, e.g. TACO; credit it in `ATTRIBUTION.md` | 50–80 |
| `images/generated/` | AI-generated scenes, only if the budget is approved; always `source: "generated"` | optional |
| `pairs/<id>/before.jpg`, `after.jpg` | Same place before and after a clean-up | 10–30 |

Prepare every photo the way the app does before it reaches the AI:

1. **Blur faces** before committing a photo (the app does this on the phone). Do not commit
   photos where people or number plates can be recognised.
2. **Resize** to at most 1024 px on the long side, JPEG, under 2 MB.
   On a Mac: `sips -Z 1024 -s format jpeg in.heic --out images/own/own_0001.jpg`.
3. **Strip metadata** (the app's canvas capture has none): `exiftool -all= images/own/*.jpg`.
   Check with `exiftool -gps:all images/own/*.jpg` (must print nothing); do not trust a
   re-export. `npx vitest run tests/eval` fails if any committed photo still has EXIF.

Privacy rules for the set (photos and labels are committed to a public repository):

- No recognisable people, children or number plates, even blurred badly. When in doubt, leave it out.
- No photos that identify a private camp, farm or home; the spot itself is fine.
- The `notes` field is public: no names, phone numbers or other personal details.
- Running the eval **sends every image to the AI provider** (as the app does), so only use
  images you are allowed to share with it.

### 2. Labels

Add one entry per image to `labels.json` **by looking at the photo**, without seeing what the AI says:

```json
{
  "file": "images/own/own_0001.jpg",
  "source": "own",
  "waste_present": true,
  "plausibility": "ok",
  "waste_types": ["plastic_bag", "rope_or_net"],
  "amount": "medium",
  "animal_risk": "high",
  "scene": "campsite",
  "lighting": "day",
  "expected_min_priority": "high",
  "labeller": "Y",
  "notes": "Bags caught on a fence near a camp"
}
```

Allowed values are the app's own (`lib/rules/types.ts`); `labels.json` is validated
strictly and a typo stops the run. Put the main waste type first in `waste_types`.

Pairs:

```json
{
  "pair_id": "p01",
  "source": "own",
  "before": "pairs/p01/before.jpg",
  "after": "pairs/p01/after.jpg",
  "spot_waste_types": ["plastic_bag"],
  "expected_verdict": "partial",
  "same_location": true,
  "labeller": "Y"
}
```

### 3. Second labeller (agreement)

Ask a second person to label 30 images on their own, then add to those entries:

```json
"second_label": { "labeller": "B", "waste_present": true, "main_type": "plastic_bag" }
```

The report then gives percent agreement and Cohen's kappa for waste present and main type.
Without a second labeller, say so in `docs/datasheet.md` (spec 11.3).

## Reading the results

- **Headline numbers use real photos only** (`public` + `own`). Generated images are reported separately.
- Metrics are split by source and by lighting, so weak spots (night, generated) are not averaged away.
- "Urgent recall": of images a person rated `high` or `critical`, the share the app's priority rules also put at `high` or above.
- "Implausible flagged": of images a person marked as screens, blurry or not waste, the share the AI also flagged.
