import { z } from "zod";
import { hasLinkOrPhone } from "@/lib/ai/text-guards";
import type { PreventionDraft } from "@/lib/ai/schemas";
import { WASTE_TYPES } from "@/lib/rules/types";
import { HOTSPOT_MAX, type Hotspot, type Patterns } from "@/lib/hotspots/patterns";

/** Bounds for preventionFacts plus the system prompt. */
export const PREVENTION_MAX_INPUT_TOKENS = 2000;
/** Output cap sent to the model (reasoning tokens count here too). */
export const PREVENTION_MAX_OUTPUT_TOKENS = 2500;

/**
 * What the AI is told about one hotspot: counts, shares and waste types. No coordinates,
 * place names, ids or words people wrote.
 */
export function preventionFacts(hotspot: Hotspot): string {
  return JSON.stringify({
    spots_so_far: hotspot.spots,
    reports_so_far: hotspot.reports,
    still_open: hotspot.open,
    cleaned: hotspot.cleaned,
    came_back_after_cleanup: hotspot.cameBack,
    high_risk_to_animals: hotspot.highRisk,
    top_waste_types: hotspot.types.slice(0, 3),
    weekend_spots: hotspot.weekendSpots,
    weekend_share_percent: hotspot.weekendShare,
    // So the draft never presents sample data as a real pattern.
    sample_spots_included: hotspot.samples,
  });
}

/** Drafts with links or phone numbers are refused: those details only ever come from people. */
export function isUsableDraft(draft: PreventionDraft): boolean {
  return !hasLinkOrPhone(draft.sign_en, draft.sign_ar, draft.post_en, draft.post_ar, draft.why_en, draft.why_ar);
}

const typeCountSchema = z.object({ type: z.enum(WASTE_TYPES), count: z.number().int().nonnegative() });

/** "lat,lng" of the rounded centre. */
export const HOTSPOT_KEY_PATTERN = /^-?\d{1,3}\.\d{3},-?\d{1,3}\.\d{3}(?:#\d{1,2})?$/;

export const hotspotSchema = z.object({
  key: z.string().regex(HOTSPOT_KEY_PATTERN),
  centre: z.object({ lat: z.number(), lng: z.number() }),
  radiusMeters: z.number().int().nonnegative(),
  spots: z.number().int().positive(),
  reports: z.number().int().nonnegative(),
  open: z.number().int().nonnegative(),
  cleaned: z.number().int().nonnegative(),
  cameBack: z.number().int().nonnegative(),
  highRisk: z.number().int().nonnegative(),
  types: z.array(typeCountSchema),
  weekendShare: z.number().int().min(0).max(100),
  weekendSpots: z.number().int().nonnegative(),
  firstSeen: z.string(),
  lastSeen: z.string(),
  samples: z.number().int().nonnegative(),
});

export const patternsResponseSchema = z.object({
  spots: z.number().int().nonnegative(),
  samples: z.number().int().nonnegative(),
  hotspots: z.array(hotspotSchema).max(HOTSPOT_MAX),
  byWeekday: z.array(z.number().int().nonnegative()).length(7),
  types: z.array(typeCountSchema),
}) satisfies z.ZodType<Patterns>;

export const PREVENTION_STATUSES = ["ready", "budget", "user_limit", "unavailable"] as const;

const bilingualSchema = z.object({ en: z.string(), ar: z.string() });
export const preventionResponseSchema = z.object({
  status: z.enum(PREVENTION_STATUSES),
  draft: z.object({ sign: bilingualSchema, post: bilingualSchema, why: bilingualSchema, model: z.string() }).nullable(),
});
export type PreventionResponse = z.infer<typeof preventionResponseSchema>;

export function toPreventionResponse(draft: PreventionDraft, model: string): PreventionResponse {
  return {
    status: "ready",
    draft: {
      sign: { en: draft.sign_en, ar: draft.sign_ar },
      post: { en: draft.post_en, ar: draft.post_ar },
      why: { en: draft.why_en, ar: draft.why_ar },
      model,
    },
  };
}
