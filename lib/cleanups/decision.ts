import { distanceMeters, type LatLng } from "@/lib/rules/geo";
import { POINTS } from "@/lib/rules/points";
import { transition } from "@/lib/rules/state";
import type { CleanupVerdict, HumanDecision, SpotStatus } from "@/lib/rules/types";

/**
 * Clean-up rules (spec US-6, 8.3, 9.3). Pure, so every branch is unit tested.
 */

/** After photos must be taken near the spot; GPS noise plus the spot's own spread. */
export const MAX_AFTER_PHOTO_DISTANCE_M = 150;

export type AfterPhotoCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "too_far_from_spot" | "not_same_place" };

/** Before the paid AI call: is the responder standing near the spot? */
export function checkAfterPhotoDistance(spot: LatLng, afterPhoto: LatLng, gpsAccuracyM: number): AfterPhotoCheck {
  // Allow for the reported accuracy, capped so a vague fix cannot stretch the limit far.
  const slack = Math.min(Math.max(gpsAccuracyM, 0), 50);
  return distanceMeters(spot, afterPhoto) <= MAX_AFTER_PHOTO_DISTANCE_M + slack ? { ok: true } : { ok: false, reason: "too_far_from_spot" };
}

/** After the AI call: spec 8.3 asks for a retake when the place does not match. */
export function checkSameLocation(isSameLocationLikely: boolean): AfterPhotoCheck {
  return isSameLocationLikely ? { ok: true } : { ok: false, reason: "not_same_place" };
}

export interface DecisionPlan {
  readonly toStatus: SpotStatus;
  readonly isVerifiedClean: boolean;
  readonly responderPoints: number;
  /**
   * Awarded to each distinct reporter of the spot. The database excludes the responder,
   * and gives the responder nothing for a spot they reported (no self-farming).
   */
  readonly reporterPoints: number;
}

export type DecisionResult = { readonly ok: true; readonly plan: DecisionPlan } | { readonly ok: false; readonly error: string };

/**
 * The spot closes only when a person confirms an AI "cleaned" verdict. Anything else
 * (partial, not cleaned, or a human who disagrees) reopens the spot for another attempt.
 */
export function planDecision(spotStatus: SpotStatus, aiVerdict: CleanupVerdict, humanDecision: HumanDecision): DecisionResult {
  const result = transition(spotStatus, { type: "review", aiVerdict, humanDecision });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  const isVerifiedClean = result.to === "cleaned";
  return {
    ok: true,
    plan: {
      toStatus: result.to,
      isVerifiedClean,
      responderPoints: isVerifiedClean ? POINTS.verifiedCleanup : 0,
      reporterPoints: isVerifiedClean ? POINTS.reportedSpotCleaned : 0,
    },
  };
}
