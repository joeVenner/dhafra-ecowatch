import { z } from "zod";
import type { MissionBriefing } from "@/lib/ai/schemas";
import { AMOUNTS, ANIMAL_RISKS, PRIORITY_LEVELS, WASTE_TYPES } from "@/lib/rules/types";
import { MISSION_MAX_STOPS, type MissionPlan } from "@/lib/mission/plan";

/**
 * What the AI is told about a run: enums, counts and distances only. No coordinates, no ids
 * and no words people wrote (voice notes could carry instructions or personal details).
 */
export function briefingFacts(plan: MissionPlan): string {
  const facts = {
    stops: plan.stops.map((stop, index) => ({
      stop: index + 1,
      priority: stop.spot.priorityLevel,
      waste_types: stop.spot.wasteTypes,
      amount: stop.spot.amount ?? "unknown",
      animal_risk: stop.spot.animalRisk ?? "unknown",
      hazard: stop.spot.isHazard,
      km_from_previous: stop.legMeters === null ? null : Math.round(stop.legMeters / 100) / 10,
      bags: stop.bags,
    })),
    total_km_straight_line: Math.round(plan.totalMeters / 100) / 10,
    bags: plan.bags,
    crew: plan.people,
    has_hazard: plan.hasHazard,
  };
  return JSON.stringify(facts);
}

/** Generous bounds for briefingFacts at MISSION_MAX_STOPS plus the system prompt. */
export const BRIEFING_MAX_INPUT_TOKENS = 2500;
/** Output cap sent to the model (reasoning tokens count here too). */
export const BRIEFING_MAX_OUTPUT_TOKENS = 2000;

const bilingualSchema = z.object({ en: z.string(), ar: z.string() });

/** A note is about a stop, never a link or a number to call: those come only from people. */
const LINK_OR_PHONE = /https?:|www\.|\d{3,}/i;

export const BRIEFING_STATUSES = ["ready", "budget", "user_limit", "unavailable"] as const;

export const missionResponseSchema = z.object({
  stops: z
    .array(
      z.object({
        id: z.string(),
        lat: z.number(),
        lng: z.number(),
        priorityLevel: z.enum(PRIORITY_LEVELS),
        wasteTypes: z.array(z.enum(WASTE_TYPES)),
        amount: z.enum(AMOUNTS).nullable(),
        animalRisk: z.enum(ANIMAL_RISKS).nullable(),
        isHazard: z.boolean(),
        legMeters: z.number().int().nonnegative().nullable(),
        bags: z.number().int().nonnegative(),
        note: bilingualSchema.nullable(),
      }),
    )
    .max(MISSION_MAX_STOPS),
  totalMeters: z.number().int().nonnegative(),
  bags: z.number().int().nonnegative(),
  hasUnknownAmount: z.boolean(),
  people: z.number().int().positive(),
  kit: z.array(bilingualSchema),
  safetySteps: z.array(bilingualSchema),
  hasHazard: z.boolean(),
  mapsLinks: z.array(z.string().startsWith("https://www.google.com/maps/dir/?")),
  leftOut: z.number().int().nonnegative(),
  outOfRange: z.number().int().nonnegative(),
  hasStart: z.boolean(),
  briefing: z.object({ summary: bilingualSchema, model: z.string() }).nullable(),
  briefingStatus: z.enum(BRIEFING_STATUSES),
});
export type MissionResponse = z.infer<typeof missionResponseSchema>;
export type BriefingStatus = (typeof BRIEFING_STATUSES)[number];

/**
 * Joins the plan and the AI's briefing. Notes for stops that do not exist are dropped, and
 * only the first note per stop is kept: the AI cannot add or move stops.
 */
export interface BriefingInput {
  readonly output: MissionBriefing;
  readonly model: string;
}

export function toMissionResponse(
  plan: MissionPlan,
  briefing: BriefingInput | null,
  briefingStatus: BriefingStatus,
): MissionResponse {
  const notes = new Map<number, { en: string; ar: string }>();
  for (const note of briefing?.output.stop_notes ?? []) {
    const isSafeText = !LINK_OR_PHONE.test(note.en) && !LINK_OR_PHONE.test(note.ar);
    if (isSafeText && note.stop <= plan.stops.length && !notes.has(note.stop)) {
      notes.set(note.stop, { en: note.en, ar: note.ar });
    }
  }
  return {
    stops: plan.stops.map((stop, index) => ({
      id: stop.spot.id,
      lat: stop.spot.lat,
      lng: stop.spot.lng,
      priorityLevel: stop.spot.priorityLevel,
      wasteTypes: [...stop.spot.wasteTypes],
      amount: stop.spot.amount,
      animalRisk: stop.spot.animalRisk,
      isHazard: stop.spot.isHazard,
      legMeters: stop.legMeters,
      bags: stop.bags,
      note: notes.get(index + 1) ?? null,
    })),
    totalMeters: plan.totalMeters,
    bags: plan.bags,
    hasUnknownAmount: plan.hasUnknownAmount,
    people: plan.people,
    kit: [...plan.kit],
    safetySteps: [...plan.safetySteps],
    hasHazard: plan.hasHazard,
    mapsLinks: [...plan.mapsLinks],
    leftOut: plan.leftOut,
    outOfRange: plan.outOfRange,
    hasStart: plan.hasStart,
    briefing: briefing ? { summary: { en: briefing.output.summary_en, ar: briefing.output.summary_ar }, model: briefing.model } : null,
    briefingStatus,
  };
}
