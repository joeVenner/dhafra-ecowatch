import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { WORKER_ROLES } from "@/lib/auth/roles";
import { requireCaller } from "@/lib/server/auth";
import { serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";
import { z } from "zod";
import { cleanupRowSchema, summarizeCleanups, workStatsSchema } from "@/lib/work/stats";

/** A worker's clean-ups are few in the pilot; the cap only bounds a runaway query. */
const CLEANUP_LIMIT = 2000;

/** GET /api/work/stats: the caller's own clean-ups, points and current assignments. */
export async function GET(request: Request): Promise<Response> {
  try {
    await connection();
    const access = await requireCaller(request, WORKER_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const me = access.caller.userId;
    const db = getAdminClient();
    const [cleanups, profile, assigned] = await Promise.all([
      db.from("cleanups").select("ai_verdict, human_verdict, kg_removed, bags_filled").eq("responder_id", me).limit(CLEANUP_LIMIT),
      db.from("profiles").select("points").eq("id", me).maybeSingle(),
      db.from("spots").select("id", { count: "exact", head: true }).eq("assigned_to", me).in("status", ["open", "claimed", "pending_review"]),
    ]);
    const failed = [cleanups, profile, assigned].find((result) => result.error);
    if (failed?.error) {
      return serverError("GET /api/work/stats", failed.error);
    }
    const body = workStatsSchema.parse({
      ...summarizeCleanups(z.array(cleanupRowSchema).parse(cleanups.data ?? [])),
      points: z.object({ points: z.number().int() }).nullable().parse(profile.data)?.points ?? 0,
      assignedNow: assigned.count ?? 0,
    });
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/work/stats", error);
  }
}
