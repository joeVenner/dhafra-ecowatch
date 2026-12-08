import { z } from "zod";
import { voiceNoteSchema } from "@/lib/voice/notes";
import { sortWorklist } from "@/lib/rules/worklist";
import { AMOUNTS, ANIMAL_RISKS, PRIORITY_LEVELS, SPOT_STATUSES, WASTE_TYPES } from "@/lib/rules/types";

/**
 * The responder worklist: active spots with exact coordinates, newest photo and
 * what this responder may do next. Pure mapping, shared by the API and its tests.
 */

/** Statuses a responder works on; cleaned and flagged spots drop off the list. */
export const WORKLIST_STATUSES = ["open", "claimed", "pending_review"] as const;
/** Spots shown; the query reads more so truncation happens after the real sort order. */
export const WORKLIST_LIMIT = 200;
export const WORKLIST_FETCH_LIMIT = 1000;

const reasonSchema = z.object({ code: z.string(), text: z.object({ en: z.string(), ar: z.string() }) });

export const worklistEntrySchema = z.object({
  id: z.string(),
  status: z.enum(SPOT_STATUSES),
  wasteTypes: z.array(z.enum(WASTE_TYPES)),
  amount: z.enum(AMOUNTS).nullable(),
  animalRisk: z.enum(ANIMAL_RISKS).nullable(),
  priorityLevel: z.enum(PRIORITY_LEVELS),
  priorityScore: z.number(),
  priorityReasons: z.array(reasonSchema),
  isHazard: z.boolean(),
  needsReview: z.boolean(),
  reportCount: z.number().int(),
  firstReportedAt: z.string(),
  lat: z.number(),
  lng: z.number(),
  photoUrl: z.string().nullable(),
  isClaimedByMe: z.boolean(),
  isAssignedToMe: z.boolean().default(false),
  canClaim: z.boolean(),
  canRelease: z.boolean(),
  voiceNote: voiceNoteSchema.nullable().default(null),
});
export type WorklistEntry = z.infer<typeof worklistEntrySchema>;

export const worklistResponseSchema = z.object({ spots: z.array(worklistEntrySchema), isTruncated: z.boolean().default(false) });

export interface SpotRow {
  readonly id: string;
  readonly status: string;
  readonly waste_types: readonly string[] | null;
  readonly amount: string | null;
  readonly animal_risk: string | null;
  readonly priority_level: string;
  readonly priority_score: number;
  readonly priority_reasons: unknown;
  readonly is_hazard: boolean;
  readonly needs_review: boolean;
  readonly report_count: number;
  readonly first_reported_at: string;
  readonly claimed_by: string | null;
  readonly assigned_to?: string | null;
}

export interface Coordinates {
  readonly lat: number;
  readonly lng: number;
}

/**
 * Builds the sorted worklist. Spots without coordinates or with unexpected values are
 * skipped (and reported) rather than breaking the whole list.
 */
export function buildWorklist(
  rows: readonly SpotRow[],
  coordinates: ReadonlyMap<string, Coordinates>,
  photoUrls: ReadonlyMap<string, string>,
  callerId: string,
  isAdmin: boolean,
): { readonly spots: readonly WorklistEntry[]; readonly skippedIds: readonly string[]; readonly isTruncated: boolean } {
  const spots: WorklistEntry[] = [];
  const skippedIds: string[] = [];
  for (const row of rows) {
    const at = coordinates.get(row.id);
    const isClaimedByMe = row.claimed_by === callerId;
    const candidate = worklistEntrySchema.safeParse({
      id: row.id,
      status: row.status,
      wasteTypes: row.waste_types ?? [],
      amount: row.amount,
      animalRisk: row.animal_risk,
      priorityLevel: row.priority_level,
      priorityScore: row.priority_score,
      priorityReasons: Array.isArray(row.priority_reasons) ? row.priority_reasons : [],
      isHazard: row.is_hazard,
      needsReview: row.needs_review,
      reportCount: row.report_count,
      firstReportedAt: row.first_reported_at,
      lat: at?.lat,
      lng: at?.lng,
      photoUrl: photoUrls.get(row.id) ?? null,
      isClaimedByMe,
      isAssignedToMe: row.assigned_to === callerId,
      canClaim: row.status === "open",
      canRelease: row.status === "claimed" && (isClaimedByMe || isAdmin),
    });
    if (candidate.success) {
      spots.push(candidate.data);
    } else {
      skippedIds.push(row.id);
    }
  }
  const sorted = sortWorklist(
    spots.map((spot) => ({ ...spot, firstReportedAt: new Date(spot.firstReportedAt), entry: spot })),
  ).map((item) => item.entry);
  // Work in hand first (my claims, decision logged 8 Dec), then what a worker admin assigned to me, then the rest.
  const rank = (spot: WorklistEntry): number => (spot.isClaimedByMe ? 0 : spot.isAssignedToMe ? 1 : 2);
  const ordered = [0, 1, 2].flatMap((group) => sorted.filter((spot) => rank(spot) === group));
  return { spots: ordered.slice(0, WORKLIST_LIMIT), skippedIds, isTruncated: ordered.length > WORKLIST_LIMIT };
}

/** Directions link for the responder's maps app. Exact coordinates go only to responders. */
export function directionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}
