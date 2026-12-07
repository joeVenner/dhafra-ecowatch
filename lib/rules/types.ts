/**
 * Shared domain vocabulary. These enums mirror the AI JSON schemas in the spec
 * (section 8.2 and 8.3) and the database check constraints (section 9.1).
 */

export const WASTE_TYPES = [
  "plastic_bag",
  "rope_or_net",
  "plastic_bottle",
  "food_waste",
  "glass",
  "metal_can",
  "construction_debris",
  "hazardous",
  "other",
] as const;
export type WasteType = (typeof WASTE_TYPES)[number];

export const HAZARD_DETAILS = [
  "none",
  "needles",
  "chemicals",
  "gas_canister",
  "batteries",
  "fire_remains",
  "other",
] as const;
export type HazardDetail = (typeof HAZARD_DETAILS)[number];

export const AMOUNTS = ["none", "small", "medium", "large"] as const;
export type Amount = (typeof AMOUNTS)[number];

export const ANIMAL_RISKS = ["low", "medium", "high"] as const;
export type AnimalRisk = (typeof ANIMAL_RISKS)[number];

export const SCENES = [
  "desert_open",
  "campsite",
  "beach",
  "roadside",
  "urban",
  "farm",
  "unknown",
] as const;
export type Scene = (typeof SCENES)[number];

export const LIGHTING = ["day", "dusk", "night"] as const;
export type Lighting = (typeof LIGHTING)[number];

export const PLAUSIBILITY = ["ok", "screen_or_print", "too_blurry", "not_waste"] as const;
export type Plausibility = (typeof PLAUSIBILITY)[number];

export const CONFIDENCE = ["low", "medium", "high"] as const;
export type Confidence = (typeof CONFIDENCE)[number];

/** Ordered from least to most urgent; the index is the rank. */
export const PRIORITY_LEVELS = ["low", "medium", "high", "critical"] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export const SPOT_STATUSES = ["open", "claimed", "pending_review", "cleaned", "flagged"] as const;
export type SpotStatus = (typeof SPOT_STATUSES)[number];

export const CLEANUP_VERDICTS = ["cleaned", "partial", "not_cleaned"] as const;
export type CleanupVerdict = (typeof CLEANUP_VERDICTS)[number];

export const HUMAN_DECISIONS = ["confirmed", "disagreed"] as const;
export type HumanDecision = (typeof HUMAN_DECISIONS)[number];

/** A short text shown to people in both UI languages. */
export interface BilingualText {
  readonly en: string;
  readonly ar: string;
}
