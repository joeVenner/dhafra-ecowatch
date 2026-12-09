import { z } from "zod";
import { AMOUNTS, CLEANUP_VERDICTS, CONFIDENCE, PLAUSIBILITY, WASTE_TYPES, type WasteType } from "@/lib/rules/types";

/**
 * How the AI does against the people who use it, from real reports only. Sample data and
 * the demo-mode mock never count: their "AI" answers were written by us, so any rate over
 * them would be invented. Every figure carries its count, and a rate is only shown once
 * MIN_SAMPLE real cases exist.
 *
 * Reporters see the AI's suggestion before they confirm, so "accepted without change" leans
 * towards agreement; it is not an accuracy score. Independent accuracy comes from the
 * offline evaluation set (eval/).
 */

/** Below this many real cases a block shows "collecting" instead of a rate. */
export const TRUST_MIN_SAMPLE = 10;
/** A waste type gets its own row once people or the AI named it this often. */
export const TRUST_MIN_TYPE_SUPPORT = 5;
/** A correction ("AI said X, people said Y") is listed once it happened this often. */
export const TRUST_MIN_CORRECTION = 2;
export const TRUST_MAX_CORRECTIONS = 3;
/** Rows read per table; far above pilot volumes. */
/** Matches the API's max_rows (supabase/config.jsonc); past this the totals cover the newest rows only. */
export const TRUST_ROW_LIMIT = 1000;
/** Model names that are not a real model: seeded sample answers and the demo-mode mock. */
export const NOT_A_MODEL = ["sample-data", "mock"] as const;

const labelSetSchema = z.object({
  waste_present: z.boolean(),
  waste_types: z.array(z.enum(WASTE_TYPES)),
  amount: z.enum(AMOUNTS).nullable().optional(),
});

/** One real photo analysis (vision call on a real report). */
export interface VisionRow {
  readonly latencyMs: number | null;
  readonly output: unknown;
}

/** One reporter confirmation of a real AI suggestion. */
export interface LabelRow {
  readonly aiLabels: unknown;
  readonly humanLabels: unknown;
}

/** One decided clean-up whose before/after check came from a real model. */
export interface CleanupDecisionRow {
  readonly aiVerdict: string | null;
  readonly humanVerdict: string | null;
}

const countSchema = z.number().int().nonnegative();

const typeStatSchema = z.object({
  type: z.enum(WASTE_TYPES),
  /** AI named it and the reporter kept it. */
  kept: countSchema,
  /** AI named it and the reporter removed it. */
  removed: countSchema,
  /** The reporter added it; the AI had missed it. */
  added: countSchema,
});

const correctionSchema = z.object({ from: z.enum(WASTE_TYPES), to: z.enum(WASTE_TYPES), count: countSchema });

export const aiTrustSchema = z.object({
  minSample: countSchema,
  photos: z.object({
    count: countSchema,
    medianSeconds: z.number().nonnegative().nullable(),
    confidence: z.object({ low: countSchema, medium: countSchema, high: countSchema }),
    /** Photos the AI flagged as not usable (a screen, too blurry, not waste). */
    flagged: countSchema,
  }),
  confirmations: z.object({
    count: countSchema,
    acceptedUnchanged: countSchema,
    wastePresentAgreed: countSchema,
    amountCompared: countSchema,
    amountAgreed: countSchema,
    types: z.array(typeStatSchema),
    corrections: z.array(correctionSchema),
  }),
  cleanups: z.object({
    count: countSchema,
    /** The person checking the clean-up confirmed the AI's before/after verdict. */
    agreed: countSchema,
    byVerdict: z.object({ cleaned: countSchema, partial: countSchema, not_cleaned: countSchema }),
  }),
});

export type AiTrust = z.infer<typeof aiTrustSchema>;
export type TypeStat = z.infer<typeof typeStatSchema>;

const visionOutputSchema = z.object({ plausibility: z.enum(PLAUSIBILITY), confidence: z.enum(CONFIDENCE) });

function median(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function summarisePhotos(rows: readonly VisionRow[]): AiTrust["photos"] {
  const confidence = { low: 0, medium: 0, high: 0 };
  let flagged = 0;
  let count = 0;
  for (const row of rows) {
    const parsed = visionOutputSchema.safeParse(row.output);
    if (!parsed.success) {
      continue;
    }
    count += 1;
    confidence[parsed.data.confidence] += 1;
    flagged += parsed.data.plausibility === "ok" ? 0 : 1;
  }
  const latencies = rows.flatMap((row) => (row.latencyMs !== null && row.latencyMs >= 0 ? [row.latencyMs] : []));
  const medianMs = median(latencies);
  return {
    // Only answers that could be read, so the confidence bars always add up to this total.
    count,
    medianSeconds: medianMs === null ? null : Math.round(medianMs / 100) / 10,
    confidence,
    flagged,
  };
}

function summariseConfirmations(rows: readonly LabelRow[]): AiTrust["confirmations"] {
  const perType = new Map<WasteType, { kept: number; removed: number; added: number }>();
  const corrections = new Map<string, number>();
  let count = 0;
  let acceptedUnchanged = 0;
  let wastePresentAgreed = 0;
  let amountCompared = 0;
  let amountAgreed = 0;

  for (const row of rows) {
    const ai = labelSetSchema.safeParse(row.aiLabels);
    const human = labelSetSchema.safeParse(row.humanLabels);
    if (!ai.success || !human.success) {
      continue;
    }
    count += 1;
    const aiTypes = new Set(ai.data.waste_types);
    const humanTypes = new Set(human.data.waste_types);
    const sameTypes = aiTypes.size === humanTypes.size && [...aiTypes].every((type) => humanTypes.has(type));
    const samePresence = ai.data.waste_present === human.data.waste_present;
    const hasBothAmounts = ai.data.amount != null && human.data.amount != null;
    // Clearing or adding an amount is a change too (null vs a value).
    const sameAmount = (ai.data.amount ?? null) === (human.data.amount ?? null);

    wastePresentAgreed += samePresence ? 1 : 0;
    amountCompared += hasBothAmounts ? 1 : 0;
    amountAgreed += hasBothAmounts && sameAmount ? 1 : 0;
    acceptedUnchanged += samePresence && sameTypes && sameAmount ? 1 : 0;

    for (const type of new Set([...aiTypes, ...humanTypes])) {
      const stat = perType.get(type) ?? { kept: 0, removed: 0, added: 0 };
      if (aiTypes.has(type) && humanTypes.has(type)) {
        stat.kept += 1;
      } else if (aiTypes.has(type)) {
        stat.removed += 1;
      } else {
        stat.added += 1;
      }
      perType.set(type, stat);
    }
    // A clean swap only (one type removed, one added), so a count never exceeds the reports behind it.
    const removedTypes = [...aiTypes].filter((type) => !humanTypes.has(type));
    const addedTypes = [...humanTypes].filter((type) => !aiTypes.has(type));
    if (removedTypes.length === 1 && addedTypes.length === 1) {
      const key = `${removedTypes[0]}>${addedTypes[0]}`;
      corrections.set(key, (corrections.get(key) ?? 0) + 1);
    }
  }

  const types = [...perType.entries()]
    .filter(([, stat]) => stat.kept + stat.removed + stat.added >= TRUST_MIN_TYPE_SUPPORT)
    .map(([type, stat]) => ({ type, ...stat }))
    .sort((a, b) => b.kept + b.removed + b.added - (a.kept + a.removed + a.added) || a.type.localeCompare(b.type));

  const topCorrections = [...corrections.entries()]
    .filter(([, total]) => total >= TRUST_MIN_CORRECTION)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TRUST_MAX_CORRECTIONS)
    .map(([key, total]) => {
      const [from, to] = key.split(">") as [WasteType, WasteType];
      return { from, to, count: total };
    });

  return { count, acceptedUnchanged, wastePresentAgreed, amountCompared, amountAgreed, types, corrections: topCorrections };
}

const verdictSchema = z.enum(CLEANUP_VERDICTS);

function summariseCleanups(rows: readonly CleanupDecisionRow[]): AiTrust["cleanups"] {
  const byVerdict = { cleaned: 0, partial: 0, not_cleaned: 0 };
  let count = 0;
  let agreed = 0;
  for (const row of rows) {
    const verdict = verdictSchema.safeParse(row.aiVerdict);
    if (!verdict.success || (row.humanVerdict !== "confirmed" && row.humanVerdict !== "disagreed")) {
      continue;
    }
    count += 1;
    byVerdict[verdict.data] += 1;
    agreed += row.humanVerdict === "confirmed" ? 1 : 0;
  }
  return { count, agreed, byVerdict };
}

/** Builds the trust summary from real rows only (the caller filters out sample and mock rows). */
export function computeAiTrust(
  vision: readonly VisionRow[],
  labels: readonly LabelRow[],
  cleanups: readonly CleanupDecisionRow[],
): AiTrust {
  return {
    minSample: TRUST_MIN_SAMPLE,
    photos: summarisePhotos(vision),
    confirmations: summariseConfirmations(labels),
    cleanups: summariseCleanups(cleanups),
  };
}

/** A share in whole percent, or null while there are fewer than TRUST_MIN_SAMPLE cases. */
export function shareOrNull(part: number, total: number): number | null {
  if (total < TRUST_MIN_SAMPLE || total <= 0) {
    return null;
  }
  const percent = (part / total) * 100;
  if (part <= 0 || part >= total) {
    return part <= 0 ? 0 : 100;
  }
  // Never shows 0% or 100% unless it really is none or all.
  return Math.min(Math.max(Math.round(percent), 1), 99);
}

/** True for model names that are real models (not seeded sample answers or the demo mock). */
export function isRealModel(model: string): boolean {
  return !(NOT_A_MODEL as readonly string[]).includes(model);
}
