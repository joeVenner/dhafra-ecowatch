import { z } from "zod";
import {
  AMOUNTS,
  ANIMAL_RISKS,
  CLEANUP_VERDICTS,
  CONFIDENCE,
  HAZARD_DETAILS,
  LIGHTING,
  PLAUSIBILITY,
  SCENES,
  WASTE_TYPES,
} from "@/lib/rules/types";

/**
 * Output schemas for every AI call (spec sections 8.2 to 8.4).
 *
 * Each schema exists twice on purpose:
 * - a JSON Schema sent to the model in strict mode (every property listed in
 *   "required", additionalProperties false, as strict mode demands), and
 * - a Zod schema that re-validates the reply, so a provider that ignores strict
 *   mode can never put unchecked data into the database.
 * Both are shared by the app and the evaluation script.
 */

type JsonSchema = Readonly<Record<string, unknown>>;

const enumOf = (values: readonly string[]): JsonSchema => ({ type: "string", enum: [...values] });

const BOX_JSON_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["label", "x", "y", "w", "h"],
  properties: {
    label: { type: "string" },
    x: { type: "number" },
    y: { type: "number" },
    w: { type: "number" },
    h: { type: "number" },
  },
};

export const VISION_JSON_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "waste_present",
    "plausibility",
    "waste_types",
    "hazard_detail",
    "amount",
    "animal_risk",
    "scene",
    "lighting",
    "boxes",
    "confidence",
    "title_en",
    "title_ar",
    "reason_en",
    "reason_ar",
  ],
  properties: {
    waste_present: { type: "boolean" },
    plausibility: enumOf(PLAUSIBILITY),
    waste_types: { type: "array", items: enumOf(WASTE_TYPES) },
    hazard_detail: enumOf(HAZARD_DETAILS),
    amount: enumOf(AMOUNTS),
    animal_risk: enumOf(ANIMAL_RISKS),
    scene: enumOf(SCENES),
    lighting: enumOf(LIGHTING),
    boxes: { type: "array", items: BOX_JSON_SCHEMA },
    confidence: enumOf(CONFIDENCE),
    title_en: { type: "string" },
    title_ar: { type: "string" },
    reason_en: { type: "string" },
    reason_ar: { type: "string" },
  },
};

export const VERIFY_JSON_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "same_location_likely", "remaining", "confidence", "reason_en", "reason_ar"],
  properties: {
    verdict: enumOf(CLEANUP_VERDICTS),
    same_location_likely: { type: "boolean" },
    remaining: { type: "array", items: BOX_JSON_SCHEMA },
    confidence: enumOf(CONFIDENCE),
    reason_en: { type: "string" },
    reason_ar: { type: "string" },
  },
};

export const VOICE_SLOTS_JSON_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["still_there", "animals_nearby", "how_long", "extra_notes", "text_en", "text_ar"],
  properties: {
    still_there: { type: ["boolean", "null"] },
    animals_nearby: { type: ["boolean", "null"] },
    how_long: enumOf(["today", "days", "weeks", "unknown"]),
    extra_notes: { type: "string" },
    text_en: { type: "string" },
    text_ar: { type: "string" },
  },
};

const MAX_TEXT = 400;
const shortText = z.string().max(MAX_TEXT);

/** Boxes are normalised to 0..1; values the model rounds slightly outside are clamped. */
const unit = z.number().finite().transform((n) => Math.min(1, Math.max(0, n)));

export const boxSchema = z
  .object({ label: z.string().max(80), x: unit, y: unit, w: unit, h: unit })
  .strict();
export type Box = z.infer<typeof boxSchema>;

export const visionAnalysisSchema = z
  .object({
    waste_present: z.boolean(),
    plausibility: z.enum(PLAUSIBILITY),
    waste_types: z.array(z.enum(WASTE_TYPES)).max(WASTE_TYPES.length),
    hazard_detail: z.enum(HAZARD_DETAILS),
    amount: z.enum(AMOUNTS),
    animal_risk: z.enum(ANIMAL_RISKS),
    scene: z.enum(SCENES),
    lighting: z.enum(LIGHTING),
    boxes: z.array(boxSchema).max(20),
    confidence: z.enum(CONFIDENCE),
    title_en: shortText,
    title_ar: shortText,
    reason_en: shortText,
    reason_ar: shortText,
  })
  .strict()
  .transform((analysis) => ({
    ...analysis,
    // Keep the list duplicate-free whatever the model returns.
    waste_types: [...new Set(analysis.waste_types)],
  }));
export type VisionAnalysis = z.infer<typeof visionAnalysisSchema>;

export const verifyAnalysisSchema = z
  .object({
    verdict: z.enum(CLEANUP_VERDICTS),
    same_location_likely: z.boolean(),
    remaining: z.array(boxSchema).max(20),
    confidence: z.enum(CONFIDENCE),
    reason_en: shortText,
    reason_ar: shortText,
  })
  .strict();
export type VerifyAnalysis = z.infer<typeof verifyAnalysisSchema>;

export const voiceSlotsSchema = z
  .object({
    still_there: z.boolean().nullable(),
    animals_nearby: z.boolean().nullable(),
    how_long: z.enum(["today", "days", "weeks", "unknown"]),
    extra_notes: z.string().max(1000),
    text_en: z.string().max(2000),
    text_ar: z.string().max(2000),
  })
  .strict();
export type VoiceSlots = z.infer<typeof voiceSlotsSchema>;

/** Crew mission briefing: short text around a plan the app already made. */
export const MISSION_NOTE_MAX = 200;
export const MISSION_SUMMARY_MAX = 500;
export const MISSION_JSON_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["summary_en", "summary_ar", "stop_notes"],
  properties: {
    summary_en: { type: "string" },
    summary_ar: { type: "string" },
    stop_notes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["stop", "en", "ar"],
        properties: { stop: { type: "integer" }, en: { type: "string" }, ar: { type: "string" } },
      },
    },
  },
};

export const missionBriefingSchema = z
  .object({
    summary_en: z.string().min(1).max(MISSION_SUMMARY_MAX),
    summary_ar: z.string().min(1).max(MISSION_SUMMARY_MAX),
    stop_notes: z
      .array(z.object({ stop: z.number().int().min(1), en: z.string().min(1).max(MISSION_NOTE_MAX), ar: z.string().min(1).max(MISSION_NOTE_MAX) }).strict())
      .max(12),
  })
  .strict();
export type MissionBriefing = z.infer<typeof missionBriefingSchema>;

/** Prevention drafts for one hotspot: a sign and a short post, for a person to edit and use. */
export const PREVENTION_SIGN_MAX = 140;
export const PREVENTION_POST_MAX = 400;
export const PREVENTION_JSON_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["sign_en", "sign_ar", "post_en", "post_ar", "why_en", "why_ar"],
  properties: {
    sign_en: { type: "string" },
    sign_ar: { type: "string" },
    post_en: { type: "string" },
    post_ar: { type: "string" },
    why_en: { type: "string" },
    why_ar: { type: "string" },
  },
};

export const preventionDraftSchema = z
  .object({
    sign_en: z.string().min(1).max(PREVENTION_SIGN_MAX),
    sign_ar: z.string().min(1).max(PREVENTION_SIGN_MAX),
    post_en: z.string().min(1).max(PREVENTION_POST_MAX),
    post_ar: z.string().min(1).max(PREVENTION_POST_MAX),
    why_en: z.string().min(1).max(PREVENTION_POST_MAX),
    why_ar: z.string().min(1).max(PREVENTION_POST_MAX),
  })
  .strict();
export type PreventionDraft = z.infer<typeof preventionDraftSchema>;


/**
 * "Ask the data": the AI only turns a staff question into one of these fixed queries. The app
 * counts the answer and writes every word shown; no number or sentence comes from the model.
 */
export const ASK_INTENTS = ["spots_reported", "spots_cleaned", "spots_open", "waste_mix", "busiest_days", "hotspots", "unsupported"] as const;
export type AskIntent = (typeof ASK_INTENTS)[number];
/** Longest period a question can cover, in days. */
export const ASK_MAX_PERIOD_DAYS = 365;

export const ASK_JSON_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["intent", "period_days", "waste_type", "animal_risk"],
  properties: {
    intent: { type: "string", enum: [...ASK_INTENTS] },
    period_days: { type: ["integer", "null"] },
    waste_type: { anyOf: [{ type: "string", enum: [...WASTE_TYPES] }, { type: "null" }] },
    animal_risk: { anyOf: [{ type: "string", enum: [...ANIMAL_RISKS] }, { type: "null" }] },
  },
};

export const askQuerySchema = z
  .object({
    intent: z.enum(ASK_INTENTS),
    period_days: z.number().int().min(1).max(ASK_MAX_PERIOD_DAYS).nullable(),
    waste_type: z.enum(WASTE_TYPES).nullable(),
    animal_risk: z.enum(ANIMAL_RISKS).nullable(),
  })
  .strict();
export type AskQuery = z.infer<typeof askQuerySchema>;

/**
 * "Suggest a worker" on the assign page: the AI picks one of up to 8 workers, shown to it only
 * as W1..W8 with their load counts (no names, emails or locations), and gives a one-line reason.
 * A person chooses whether to use it.
 */
export const ASSIGN_CANDIDATE_LABELS = ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"] as const;
export const ASSIGN_REASON_MAX = 240;

export const ASSIGN_HINT_JSON_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["worker", "reason_en", "reason_ar"],
  properties: {
    worker: { type: "string", enum: [...ASSIGN_CANDIDATE_LABELS] },
    reason_en: { type: "string" },
    reason_ar: { type: "string" },
  },
};

export const assignHintSchema = z
  .object({
    worker: z.enum(ASSIGN_CANDIDATE_LABELS),
    reason_en: z.string().min(1).max(ASSIGN_REASON_MAX),
    reason_ar: z.string().min(1).max(ASSIGN_REASON_MAX),
  })
  .strict();
export type AssignHint = z.infer<typeof assignHintSchema>;
