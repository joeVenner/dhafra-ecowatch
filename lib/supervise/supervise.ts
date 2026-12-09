import { z } from "zod";
import { ROLES } from "@/lib/auth/roles";
import { AMOUNTS, PRIORITY_LEVELS, SPOT_STATUSES, WASTE_TYPES } from "@/lib/rules/types";
import type { ApiErrorCode } from "@/lib/server/http";

/** Worker admin (supervisor) panel: team workload, spots to assign and the review queue. */

export const SPOTS_TO_ASSIGN_LIMIT = 100;
export const REVIEW_LIMIT = 50;

export const REVIEW_ACTIONS = ["approve", "flag", "unflag", "reopen"] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

export const REVIEW_REASONS = ["ai_unsure", "doubtful_cleanup", "hidden"] as const;
export type ReviewReason = (typeof REVIEW_REASONS)[number];

export const assignBodySchema = z.object({ assigneeId: z.uuid().nullable() }).strict();
export const reviewBodySchema = z.object({ action: z.enum(REVIEW_ACTIONS) }).strict();

export const teamMemberSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  nickname: z.string().nullable(),
  role: z.enum(ROLES),
  assignedOpen: z.number().int(),
  claimed: z.number().int(),
  /** Verified clean-ups since midnight in the UAE. */
  cleanedToday: z.number().int(),
  cleaned7d: z.number().int(),
});
export type TeamMember = z.infer<typeof teamMemberSchema>;

const spotBase = {
  id: z.string(),
  status: z.enum(SPOT_STATUSES),
  wasteTypes: z.array(z.enum(WASTE_TYPES)),
  amount: z.enum(AMOUNTS).nullable(),
  priorityLevel: z.enum(PRIORITY_LEVELS),
  isHazard: z.boolean(),
  reportCount: z.number().int(),
  firstReportedAt: z.string(),
};

export const assignableSpotSchema = z.object({ ...spotBase, priorityScore: z.number(), assignedTo: z.string().nullable() });
export type AssignableSpot = z.infer<typeof assignableSpotSchema>;

export const reviewItemSchema = z.object({
  ...spotBase,
  reason: z.enum(REVIEW_REASONS),
  photoUrl: z.string().nullable(),
  afterPhotoUrl: z.string().nullable(),
});
export type ReviewItem = z.infer<typeof reviewItemSchema>;

export const superviseResponseSchema = z.object({
  team: z.array(teamMemberSchema),
  spots: z.array(assignableSpotSchema),
  review: z.array(reviewItemSchema),
});
export type SuperviseResponse = z.infer<typeof superviseResponseSchema>;

/** Why a spot is in the review queue, or null when it does not belong there. */
export function reviewReasonFor(status: string, needsReview: boolean): ReviewReason | null {
  if (status === "flagged") {
    return "hidden";
  }
  if (!needsReview) {
    return null;
  }
  return status === "cleaned" ? "doubtful_cleanup" : "ai_unsure";
}

/** The review actions that fit an item; the database checks them again. */
export function actionsFor(reason: ReviewReason, status: string): readonly ReviewAction[] {
  if (reason === "hidden") {
    return ["unflag"];
  }
  if (reason === "doubtful_cleanup") {
    return ["approve", "reopen"];
  }
  return status === "open" || status === "claimed" ? ["approve", "flag"] : ["approve"];
}

/** Unassigned spots first, then the highest priority, then the oldest. */
export function sortSpotsToAssign<T extends { readonly assignedTo: string | null; readonly priorityScore: number; readonly firstReportedAt: string }>(
  spots: readonly T[],
): T[] {
  return [...spots].sort(
    (a, b) =>
      Number(a.assignedTo !== null) - Number(b.assignedTo !== null) ||
      b.priorityScore - a.priorityScore ||
      a.firstReportedAt.localeCompare(b.firstReportedAt),
  );
}

export type SuperviseOutcome = { readonly ok: true } | { readonly ok: false; readonly code: ApiErrorCode; readonly detail?: string };

/** Maps the SQL functions' result codes to API errors. */
export function superviseOutcome(result: unknown): SuperviseOutcome {
  switch (result) {
    case "ok":
      return { ok: true };
    case "forbidden":
      return { ok: false, code: "forbidden", detail: "not_reviewer" };
    case "not_found":
      return { ok: false, code: "not_found" };
    case "not_assignable":
    case "wrong_status":
      return { ok: false, code: "conflict", detail: "wrong_status" };
    case "invalid_assignee":
      return { ok: false, code: "invalid_request", detail: "invalid_assignee" };
    case "invalid_action":
      return { ok: false, code: "invalid_request", detail: "invalid_action" };
    default:
      return { ok: false, code: "server_error" };
  }
}
