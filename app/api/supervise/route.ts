import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { REVIEW_ROLES } from "@/lib/auth/roles";
import { requireCaller } from "@/lib/server/auth";
import { serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  REVIEW_LIMIT,
  reviewReasonFor,
  sortSpotsToAssign,
  SPOTS_TO_ASSIGN_LIMIT,
  type AssignableSpot,
  type ReviewItem,
  superviseResponseSchema,
  type SuperviseResponse,
  type TeamMember,
} from "@/lib/supervise/supervise";

/** Signed photo links last long enough to review the queue, not to be shared around. */
const PHOTO_URL_TTL_S = 15 * 60;
const SPOT_FIELDS = "id, status, waste_types, amount, priority_level, priority_score, is_hazard, needs_review, report_count, first_reported_at, assigned_to";

interface SpotRow {
  readonly id: string;
  readonly status: AssignableSpot["status"];
  readonly waste_types: AssignableSpot["wasteTypes"];
  readonly amount: AssignableSpot["amount"];
  readonly priority_level: AssignableSpot["priorityLevel"];
  readonly priority_score: number;
  readonly is_hazard: boolean;
  readonly needs_review: boolean;
  readonly report_count: number;
  readonly first_reported_at: string;
  readonly assigned_to: string | null;
}

interface TeamRow {
  readonly id: string;
  readonly email: string | null;
  readonly nickname: string | null;
  readonly role: TeamMember["role"];
  readonly assigned_open: number;
  readonly claimed: number;
  readonly cleaned_7d: number;
}

function toSpotBase(row: SpotRow) {
  return {
    id: row.id,
    status: row.status,
    wasteTypes: row.waste_types,
    amount: row.amount,
    priorityLevel: row.priority_level,
    isHazard: row.is_hazard,
    reportCount: row.report_count,
    firstReportedAt: row.first_reported_at,
  };
}

/** GET /api/supervise: team workload, spots to assign and the review queue. Worker admins and admins only. */
export async function GET(request: Request): Promise<Response> {
  try {
    await connection();
    const access = await requireCaller(request, REVIEW_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const db = getAdminClient();
    const [team, active, unsure, hidden] = await Promise.all([
      db.rpc("supervise_team"),
      db.from("spots").select(SPOT_FIELDS).in("status", ["open", "claimed"]).order("priority_score", { ascending: false }).limit(SPOTS_TO_ASSIGN_LIMIT * 3),
      // Two queries, so a burst of unsure reports can never push hidden spots out of the queue.
      db.from("spots").select(SPOT_FIELDS).eq("needs_review", true).neq("status", "flagged").order("last_reported_at", { ascending: false }).limit(REVIEW_LIMIT),
      db.from("spots").select(SPOT_FIELDS).eq("status", "flagged").order("last_reported_at", { ascending: false }).limit(REVIEW_LIMIT),
    ]);
    const failed = [team, active, unsure, hidden].find((result) => result.error);
    if (failed?.error) {
      return serverError("GET /api/supervise", failed.error);
    }

    const reviewRows = [...((unsure.data ?? []) as SpotRow[]), ...((hidden.data ?? []) as SpotRow[])].flatMap((row) => {
      const reason = reviewReasonFor(row.status, row.needs_review);
      return reason ? [{ row, reason }] : [];
    });
    const photoUrls = await signedPhotoUrls(db, reviewRows.map(({ row }) => row.id), reviewRows.filter(({ reason }) => reason === "doubtful_cleanup").map(({ row }) => row.id));

    // Validated on the way out: a changed column fails loudly here instead of silently in the browser.
    const body: SuperviseResponse = superviseResponseSchema.parse({
      team: ((team.data ?? []) as TeamRow[]).map((row) => ({
        id: row.id,
        email: row.email,
        nickname: row.nickname,
        role: row.role,
        assignedOpen: row.assigned_open,
        claimed: row.claimed,
        cleaned7d: row.cleaned_7d,
      })),
      spots: sortSpotsToAssign(
        ((active.data ?? []) as SpotRow[]).map((row): AssignableSpot => ({ ...toSpotBase(row), priorityScore: row.priority_score, assignedTo: row.assigned_to })),
      ).slice(0, SPOTS_TO_ASSIGN_LIMIT),
      review: reviewRows.map(({ row, reason }): ReviewItem => ({
        ...toSpotBase(row),
        reason,
        photoUrl: photoUrls.before.get(row.id) ?? null,
        afterPhotoUrl: photoUrls.after.get(row.id) ?? null,
      })),
    });
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/supervise", error);
  }
}

/** Newest report photo for each review item, and the newest after photo for doubtful clean-ups. Photos are optional. */
async function signedPhotoUrls(
  db: ReturnType<typeof getAdminClient>,
  spotIds: readonly string[],
  cleanupSpotIds: readonly string[],
): Promise<{ before: Map<string, string>; after: Map<string, string> }> {
  const before = new Map<string, string>();
  const after = new Map<string, string>();
  if (spotIds.length === 0) {
    return { before, after };
  }
  const pathsBySpot = { before: new Map<string, string>(), after: new Map<string, string>() };
  const { data: details, error: detailsError } = await db.rpc("worklist_details", { spot_ids: [...spotIds] });
  if (detailsError) {
    console.error("[api] supervise photos failed", detailsError);
    return { before, after };
  }
  for (const detail of (details ?? []) as { id: string; photo_path: string | null }[]) {
    if (detail.photo_path) {
      pathsBySpot.before.set(detail.id, detail.photo_path);
    }
  }
  if (cleanupSpotIds.length > 0) {
    const { data: cleanups, error: cleanupsError } = await db
      .from("cleanups")
      .select("spot_id, after_photo_path")
      .in("spot_id", [...cleanupSpotIds])
      .order("created_at", { ascending: false })
      .limit(REVIEW_LIMIT * 5);
    if (cleanupsError) {
      console.error("[api] supervise after photos failed", cleanupsError);
    }
    for (const cleanup of (cleanups ?? []) as { spot_id: string; after_photo_path: string }[]) {
      if (!pathsBySpot.after.has(cleanup.spot_id)) {
        pathsBySpot.after.set(cleanup.spot_id, cleanup.after_photo_path);
      }
    }
  }
  const paths = [...new Set([...pathsBySpot.before.values(), ...pathsBySpot.after.values()])];
  if (paths.length === 0) {
    return { before, after };
  }
  const { data: signed, error: signError } = await db.storage.from("photos").createSignedUrls(paths, PHOTO_URL_TTL_S);
  if (signError) {
    console.error("[api] supervise photo signing failed", signError);
    return { before, after };
  }
  const urlByPath = new Map((signed ?? []).flatMap((entry) => (typeof entry.path === "string" && entry.signedUrl && !entry.error ? [[entry.path, entry.signedUrl] as const] : [])));
  for (const [kind, map] of [["before", before], ["after", after]] as const) {
    for (const [spotId, photoPath] of pathsBySpot[kind]) {
      const url = urlByPath.get(photoPath);
      if (url) {
        map.set(spotId, url);
      }
    }
  }
  return { before, after };
}
