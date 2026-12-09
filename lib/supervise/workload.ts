import { z } from "zod";
import { ASSIGN_CANDIDATE_LABELS, type AssignHint } from "@/lib/ai/schemas";
import { hasLinkOrPhone } from "@/lib/ai/text-guards";
import type { AssignableSpot, TeamMember } from "./supervise";

/**
 * Workload on the assign page: who is free, who is busy, and the order in which workers are
 * offered for a new spot. Plain rules, unit-tested; the AI suggestion only picks among the
 * workers these rules put first.
 */

/** busy: cleaning a spot now; queued: has spots waiting; free: neither. */
export type WorkerState = "free" | "queued" | "busy";

export function workerState(member: Pick<TeamMember, "claimed" | "assignedOpen">): WorkerState {
  if (member.claimed > 0) {
    return "busy";
  }
  return member.assignedOpen > 0 ? "queued" : "free";
}

/** A spot being cleaned now weighs twice a spot that is only waiting. */
export function loadScore(member: Pick<TeamMember, "claimed" | "assignedOpen">): number {
  return member.claimed * 2 + member.assignedOpen;
}

/** Workers only (worker admins and admins do not clean), least busy first. */
export function workersByLoad(team: readonly TeamMember[]): TeamMember[] {
  return team
    .filter((member) => member.role === "responder")
    .sort(
      (a, b) =>
        loadScore(a) - loadScore(b) ||
        a.cleanedToday - b.cleanedToday ||
        a.cleaned7d - b.cleaned7d ||
        a.id.localeCompare(b.id),
    );
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** UAE time has no daylight saving: always UTC+4. */
const UAE_OFFSET_MS = 4 * 60 * 60 * 1000;

/** Midnight in the UAE at the start of `now`'s UAE day, as an instant. */
export function startOfUaeDay(now: Date): Date {
  const local = now.getTime() + UAE_OFFSET_MS;
  return new Date(local - (local % DAY_MS) - UAE_OFFSET_MS);
}

export const ASSIGN_MAX_CANDIDATES = ASSIGN_CANDIDATE_LABELS.length;
export const ASSIGN_HINT_MAX_INPUT_TOKENS = 1500;
export const ASSIGN_HINT_MAX_OUTPUT_TOKENS = 1500;


/** What the AI sees: the spot's enums and counts, and workers as W1..W8 with counts. No names, ids or places. */
export function assignFacts(spot: AssignableSpot, candidates: readonly TeamMember[], now: Date): string {
  return JSON.stringify({
    spot: {
      waste_types: spot.wasteTypes,
      amount: spot.amount,
      priority: spot.priorityLevel,
      hazard: spot.isHazard,
      reports: spot.reportCount,
      days_waiting: Math.max(0, Math.floor((now.getTime() - new Date(spot.firstReportedAt).getTime()) / DAY_MS)),
    },
    workers: candidates.slice(0, ASSIGN_MAX_CANDIDATES).map((member, index) => ({
      label: ASSIGN_CANDIDATE_LABELS[index],
      cleaning_now: member.claimed,
      assigned_open: member.assignedOpen,
      cleaned_today: member.cleanedToday,
      cleaned_7d: member.cleaned7d,
    })),
  });
}

/** The worker the AI picked, or null if it named a label beyond the list or its reason has a link or number to call. */
export function pickedWorker(hint: AssignHint, candidates: readonly TeamMember[]): TeamMember | null {
  if (hasLinkOrPhone(hint.reason_en, hint.reason_ar)) {
    return null;
  }
  const index = ASSIGN_CANDIDATE_LABELS.indexOf(hint.worker);
  return index < Math.min(candidates.length, ASSIGN_MAX_CANDIDATES) ? (candidates[index] ?? null) : null;
}

export const ASSIGN_HINT_STATUSES = ["ready", "no_workers", "budget", "user_limit", "unavailable"] as const;

export const assignHintResponseSchema = z.object({
  status: z.enum(ASSIGN_HINT_STATUSES),
  hint: z.object({ workerId: z.string(), reason: z.object({ en: z.string(), ar: z.string() }), model: z.string() }).nullable(),
});
export type AssignHintResponse = z.infer<typeof assignHintResponseSchema>;
