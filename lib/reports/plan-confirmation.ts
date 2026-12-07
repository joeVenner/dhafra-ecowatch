import type { VisionAnalysis } from "@/lib/ai/schemas";
import { mergeWasteTypes, selectDedupTarget } from "@/lib/rules/dedup";
import { computePriority, type PriorityResult } from "@/lib/rules/priority";
import { ANIMAL_RISKS, AMOUNTS, type Amount, type AnimalRisk, type Scene, type SpotStatus, type WasteType } from "@/lib/rules/types";

/**
 * Decides what a reporter's confirmation does (US-2, US-4): nothing on the map
 * (no waste), merge into a nearby spot, or create a new spot. Pure, so the whole
 * decision is unit tested; the route only executes the plan.
 */

export interface HumanLabels {
  readonly wastePresent: boolean;
  readonly wasteTypes: readonly WasteType[];
  readonly amount: Amount;
}

export interface NearbySpot {
  readonly id: string;
  readonly status: SpotStatus;
  readonly wasteTypes: readonly WasteType[];
  readonly amount: Amount | null;
  readonly animalRisk: AnimalRisk | null;
  readonly scene: Scene | null;
  readonly reportCount: number;
  readonly distanceM: number;
}

export interface SpotFields {
  readonly wasteTypes: readonly WasteType[];
  readonly amount: Amount;
  readonly animalRisk: AnimalRisk;
  readonly scene: Scene;
  readonly reportCount: number;
  readonly priority: PriorityResult;
  readonly isHazard: boolean;
}

export type ConfirmationPlan =
  | { readonly kind: "no_spot"; readonly agreed: boolean }
  | { readonly kind: "create"; readonly agreed: boolean; readonly spot: SpotFields }
  | { readonly kind: "merge"; readonly agreed: boolean; readonly spotId: string; readonly spot: SpotFields };

function sameTypes(a: readonly WasteType[], b: readonly WasteType[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  return setA.size === setB.size && [...setA].every((type) => setB.has(type));
}

/** Human and AI agree when they match on waste presence and on the set of waste types. */
export function labelsAgree(ai: VisionAnalysis, human: HumanLabels): boolean {
  return ai.waste_present === human.wastePresent && sameTypes(ai.waste_types, human.wasteTypes);
}

function larger<T extends string>(order: readonly T[], a: T | null, b: T): T {
  if (a === null) {
    return b;
  }
  return order.indexOf(a) >= order.indexOf(b) ? a : b;
}

function buildSpotFields(
  ai: VisionAnalysis,
  wasteTypes: readonly WasteType[],
  amount: Amount,
  animalRisk: AnimalRisk,
  scene: Scene,
  reportCount: number,
  animalsNearby: boolean | null,
): SpotFields {
  const priority = computePriority({
    wastePresent: true,
    plausibility: ai.plausibility,
    wasteTypes,
    amount,
    animalRisk,
    scene,
    animalsNearby,
    reportCount,
  });
  return { wasteTypes, amount, animalRisk, scene, reportCount, priority, isHazard: wasteTypes.includes("hazardous") };
}

export function planConfirmation(input: {
  readonly ai: VisionAnalysis;
  readonly human: HumanLabels;
  readonly nearby: readonly NearbySpot[];
  readonly dedupRadiusM: number;
  readonly animalsNearby: boolean | null;
}): ConfirmationPlan {
  const { ai, human, nearby, dedupRadiusM, animalsNearby } = input;
  const agreed = labelsAgree(ai, human);

  if (!human.wastePresent || human.wasteTypes.length === 0) {
    return { kind: "no_spot", agreed };
  }

  const target = selectDedupTarget(
    nearby.map((spot) => ({ id: spot.id, status: spot.status, wasteTypes: spot.wasteTypes, distanceM: spot.distanceM })),
    human.wasteTypes,
    dedupRadiusM,
  );
  const existing = target ? nearby.find((spot) => spot.id === target.id) : undefined;

  if (!existing) {
    return {
      kind: "create",
      agreed,
      spot: buildSpotFields(ai, human.wasteTypes, human.amount, ai.animal_risk, ai.scene, 1, animalsNearby),
    };
  }

  // Merging only ever raises the spot's description: union of types, larger amount, higher risk.
  const mergedRisk = larger(ANIMAL_RISKS, existing.animalRisk, ai.animal_risk);
  const spot = buildSpotFields(
    ai,
    mergeWasteTypes(existing.wasteTypes, human.wasteTypes),
    larger(AMOUNTS, existing.amount, human.amount),
    mergedRisk,
    existing.scene ?? ai.scene,
    existing.reportCount + 1,
    animalsNearby,
  );
  return { kind: "merge", agreed, spotId: existing.id, spot };
}

