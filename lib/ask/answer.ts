import { z } from "zod";
import { ASK_INTENTS, ASK_MAX_PERIOD_DAYS, type AskQuery } from "@/lib/ai/schemas";
import { median } from "@/lib/insights/aggregate";
import { findPatterns, groupNearby, HOTSPOT_MIN_SPOTS, type PatternSpot } from "@/lib/hotspots/patterns";
import { ANIMAL_RISKS, WASTE_TYPES } from "@/lib/rules/types";

/** Longest question accepted, in characters. */
export const ASK_QUESTION_MAX = 200;
/** Bounds for the system prompt plus the question. */
export const ASK_MAX_INPUT_TOKENS = 1200;
/** Output cap sent to the model (reasoning tokens count here too). */
export const ASK_MAX_OUTPUT_TOKENS = 1500;

const DAY_MS = 86_400_000;
const countSchema = z.number().int().nonnegative();
const typeCountSchema = z.object({ type: z.enum(WASTE_TYPES), count: countSchema });

/** The query as the app understood it, in app terms (shown back to staff so they can check it). */
export const askQueryViewSchema = z.object({
  intent: z.enum(ASK_INTENTS),
  periodDays: z.number().int().min(1).max(ASK_MAX_PERIOD_DAYS).nullable(),
  wasteType: z.enum(WASTE_TYPES).nullable(),
  animalRisk: z.enum(ANIMAL_RISKS).nullable(),
});
export type AskQueryView = z.infer<typeof askQueryViewSchema>;

/** Every number here is counted by the app from rounded spot data. */
export const askAnswerSchema = z.object({
  query: askQueryViewSchema,
  /** Spots counted (for waste_mix and busiest_days: spots in the period and filter). */
  count: countSchema,
  /** How many of the counted spots are sample data. */
  samples: countSchema,
  medianDaysToClean: z.number().nonnegative().nullable(),
  oldestOpenDays: countSchema.nullable(),
  types: z.array(typeCountSchema),
  byWeekday: z.array(countSchema).length(7),
  hotspots: countSchema,
  /** True when the spot read hit its row limit, so counts cover only the newest spots. */
  isTruncated: z.boolean(),
  /** How many spots the counts were taken from. */
  basisSpots: countSchema,
});
export type AskAnswer = z.infer<typeof askAnswerSchema>;

export const ASK_STATUSES = ["ready", "budget", "user_limit", "unavailable"] as const;
export const askResponseSchema = z.object({ status: z.enum(ASK_STATUSES), answer: askAnswerSchema.nullable(), model: z.string().nullable() });
export type AskResponse = z.infer<typeof askResponseSchema>;

export function toQueryView(query: AskQuery): AskQueryView {
  // "Still open" is about now, and hotspots are grouped over all time, so a period would not
  // match what is counted. An unsupported question is answered with nothing, so no filters.
  return {
    intent: query.intent,
    periodDays: query.intent === "spots_open" || query.intent === "hotspots" || query.intent === "unsupported" ? null : query.period_days,
    wasteType: query.intent === "unsupported" ? null : query.waste_type,
    animalRisk: query.intent === "unsupported" ? null : query.animal_risk,
  };
}

function matchesFilters(spot: PatternSpot, query: AskQueryView): boolean {
  return (query.wasteType === null || spot.wasteTypes.includes(query.wasteType)) && (query.animalRisk === null || spot.animalRisk === query.animalRisk);
}

/** All time includes rows without the date (for example sample clean-ups); a period needs it. */
function isWithin(iso: string | null, periodDays: number | null, now: number): boolean {
  if (periodDays === null) {
    return true;
  }
  return iso !== null && now - Date.parse(iso) <= periodDays * DAY_MS;
}

/**
 * Answers a query from rounded spots. Pure: the same spots, query and time give the same answer.
 * rowLimit: the most spots the caller reads; reaching it means older spots were left out.
 */
export function answerQuery(spots: readonly PatternSpot[], query: AskQueryView, now: Date, rowLimit: number): AskAnswer {
  const at = now.getTime();
  const filtered = spots.filter((spot) => matchesFilters(spot, query));
  const empty: AskAnswer = {
    query,
    count: 0,
    samples: 0,
    medianDaysToClean: null,
    oldestOpenDays: null,
    types: [],
    byWeekday: [0, 0, 0, 0, 0, 0, 0],
    hotspots: 0,
    isTruncated: spots.length >= rowLimit,
    basisSpots: spots.length,
  };
  const counted = (group: readonly PatternSpot[]) => ({ count: group.length, samples: group.filter((spot) => spot.isSample).length });

  switch (query.intent) {
    case "unsupported":
      return empty;
    case "spots_reported":
      return { ...empty, ...counted(filtered.filter((spot) => isWithin(spot.firstReportedAt, query.periodDays, at))) };
    case "spots_cleaned": {
      const cleaned = filtered.filter((spot) => spot.status === "cleaned" && isWithin(spot.cleanedAt, query.periodDays, at));
      const days = cleaned.flatMap((spot) => (spot.cleanedAt === null ? [] : [Math.max(0, (Date.parse(spot.cleanedAt) - Date.parse(spot.firstReportedAt)) / DAY_MS)]));
      const middle = median(days);
      return { ...empty, ...counted(cleaned), medianDaysToClean: middle === null ? null : Math.round(middle * 10) / 10 };
    }
    case "spots_open": {
      const open = filtered.filter((spot) => spot.status !== "cleaned");
      const ages = open.map((spot) => Math.floor((at - Date.parse(spot.firstReportedAt)) / DAY_MS));
      return { ...empty, ...counted(open), oldestOpenDays: ages.length === 0 ? null : Math.max(...ages) };
    }
    case "waste_mix":
    case "busiest_days": {
      const inPeriod = filtered.filter((spot) => isWithin(spot.firstReportedAt, query.periodDays, at));
      const patterns = findPatterns(inPeriod);
      return { ...empty, ...counted(inPeriod), types: patterns.types.slice(0, 6), byWeekday: [...patterns.byWeekday] };
    }
    case "hotspots": {
      // Every qualifying group, not the page's top 10; samples counted among their members.
      const groups = groupNearby(filtered).filter((group) => group.length >= HOTSPOT_MIN_SPOTS);
      return { ...empty, ...counted(groups.flat()), hotspots: groups.length };
    }
  }
}
