import { z } from "zod";
import { visionAnalysisSchema } from "@/lib/ai/schemas";
import { REVIEW_ROLES, WORKER_ROLES, type Role } from "@/lib/auth/roles";
import { DEMO_AI_MODEL } from "@/lib/demo/plan";
import { WORKLIST_STATUSES } from "@/lib/responders/worklist";
import { AMOUNTS, CLEANUP_VERDICTS, WASTE_TYPES } from "@/lib/rules/types";
import { timelineEventSchema, type AiDescription, type ConfirmedLabels, type SpotCleanup, type TimelineEvent } from "./spot-detail";

/** Pure server-side mapping for GET /api/work/spots/[id], shared with its tests. */

/**
 * Who may open which spot. Every worker sees what is on the worklist; worker admins and admins
 * may also open cleaned and flagged spots (for review), so exact locations of closed spots are
 * not handed to every responder.
 */
export function canOpenSpot(status: string, role: Role): boolean {
  if (!WORKER_ROLES.includes(role)) {
    return false;
  }
  if (REVIEW_ROLES.includes(role)) {
    return true;
  }
  return (WORKLIST_STATUSES as readonly string[]).includes(status);
}

/** The stored vision output of one report, or null when it is missing or does not parse. */
export function toAiDescription(model: string, output: unknown): AiDescription | null {
  const parsed = visionAnalysisSchema.safeParse(output);
  if (!parsed.success) {
    return null;
  }
  const analysis = parsed.data;
  return {
    source: model === DEMO_AI_MODEL ? "sample" : "model",
    title: { en: analysis.title_en, ar: analysis.title_ar },
    reason: { en: analysis.reason_en, ar: analysis.reason_ar },
    confidence: analysis.confidence,
    wasteTypes: analysis.waste_types,
    amount: analysis.amount,
    animalRisk: analysis.animal_risk,
    hazardDetail: analysis.hazard_detail,
    boxes: analysis.boxes,
  };
}

const humanLabelsSchema = z.object({
  waste_present: z.boolean(),
  waste_types: z.array(z.enum(WASTE_TYPES)),
  amount: z.enum(AMOUNTS).nullable().optional(),
});

/** What the reporter confirmed (label_events.human_labels), or null when absent or malformed. */
export function toConfirmedLabels(humanLabels: unknown): ConfirmedLabels | null {
  const parsed = humanLabelsSchema.safeParse(humanLabels);
  if (!parsed.success) {
    return null;
  }
  return { wastePresent: parsed.data.waste_present, wasteTypes: parsed.data.waste_types, amount: parsed.data.amount ?? null };
}

/** Keeps the first row per key from rows already sorted newest first. */
export function newestByKey<T>(rows: readonly T[], keyOf: (row: T) => string | null): ReadonlyMap<string, T> {
  const newest = new Map<string, T>();
  for (const row of rows) {
    const key = keyOf(row);
    if (key !== null && !newest.has(key)) {
      newest.set(key, row);
    }
  }
  return newest;
}

export interface AuditRow {
  readonly created_at: string;
  readonly from_status: string | null;
  readonly to_status: string | null;
}

/**
 * Status history, newest first. Only real status changes are kept: other audit rows (an
 * assignment stores "assign:<user id>" in the status columns, an approval keeps the same
 * status) are dropped, so no user id can reach a worker through the history.
 */
export function toTimeline(rows: readonly AuditRow[]): readonly TimelineEvent[] {
  return rows.flatMap((row) => {
    if (row.from_status !== null && row.from_status === row.to_status) {
      return [];
    }
    const parsed = timelineEventSchema.safeParse({ at: row.created_at, fromStatus: row.from_status, toStatus: row.to_status });
    return parsed.success ? [parsed.data] : [];
  });
}

export interface CleanupRow {
  readonly id: string;
  readonly created_at: string;
  readonly after_photo_path: string;
  readonly ai_verdict: string | null;
  readonly human_verdict: string | null;
  readonly kg_removed: number | string | null;
  readonly bags_filled: number | null;
}

const aiVerdictSchema = z.enum(CLEANUP_VERDICTS);
const humanVerdictSchema = z.enum(["confirmed", "disagreed"]);

/** One clean-up attempt; unexpected verdict values become null instead of failing the page. */
export function toSpotCleanup(row: CleanupRow, afterPhotoUrl: string | null): SpotCleanup {
  const kg = row.kg_removed === null ? null : Number(row.kg_removed);
  return {
    id: row.id,
    createdAt: row.created_at,
    afterPhotoUrl,
    aiVerdict: aiVerdictSchema.safeParse(row.ai_verdict).data ?? null,
    humanVerdict: humanVerdictSchema.safeParse(row.human_verdict).data ?? null,
    kgRemoved: kg !== null && Number.isFinite(kg) ? kg : null,
    bagsFilled: row.bags_filled,
  };
}
