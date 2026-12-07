import type { CleanupVerdict, HumanDecision, SpotStatus } from "./types";

/**
 * Spot state machine (spec section 9.3).
 *
 *   open --claim--> claimed --after photo--> pending_review
 *   pending_review --human confirms AI "cleaned"--> cleaned
 *   pending_review --anything else--> open
 *   claimed --release--> open
 *   open | claimed --admin flag--> flagged
 *
 * A spot closes only when a person confirms the AI's "cleaned" verdict.
 */

export type SpotEvent =
  | { readonly type: "claim" }
  | { readonly type: "release" }
  | { readonly type: "submit_after_photo" }
  | { readonly type: "review"; readonly aiVerdict: CleanupVerdict; readonly humanDecision: HumanDecision }
  | { readonly type: "flag" };

export type TransitionResult =
  | { readonly ok: true; readonly from: SpotStatus; readonly to: SpotStatus }
  | { readonly ok: false; readonly from: SpotStatus; readonly error: string };

function allowed(from: SpotStatus, to: SpotStatus): TransitionResult {
  return { ok: true, from, to };
}

function rejected(from: SpotStatus, event: SpotEvent): TransitionResult {
  return { ok: false, from, error: `Cannot apply "${event.type}" to a spot that is "${from}"` };
}

export function transition(from: SpotStatus, event: SpotEvent): TransitionResult {
  switch (event.type) {
    case "claim":
      return from === "open" ? allowed(from, "claimed") : rejected(from, event);
    case "release":
      return from === "claimed" ? allowed(from, "open") : rejected(from, event);
    case "submit_after_photo":
      return from === "claimed" ? allowed(from, "pending_review") : rejected(from, event);
    case "review": {
      if (from !== "pending_review") {
        return rejected(from, event);
      }
      const isVerifiedClean = event.aiVerdict === "cleaned" && event.humanDecision === "confirmed";
      return allowed(from, isVerifiedClean ? "cleaned" : "open");
    }
    case "flag":
      return from === "open" || from === "claimed" ? allowed(from, "flagged") : rejected(from, event);
  }
}

/** Flagged is terminal in the MVP: the spec defines no un-flag transition; an admin fixes it in SQL. */
export function isClosed(status: SpotStatus): boolean {
  return status === "cleaned" || status === "flagged";
}
