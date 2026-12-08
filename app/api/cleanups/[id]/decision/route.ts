import { z } from "zod";
import { planDecision } from "@/lib/cleanups/decision";
import { CLEANUP_VERDICTS, HUMAN_DECISIONS, SPOT_STATUSES } from "@/lib/rules/types";
import { REVIEW_ROLES, WORKER_ROLES } from "@/lib/auth/roles";
import { requireCaller } from "@/lib/server/auth";
import { apiError, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

const bodySchema = z
  .object({
    decision: z.enum(HUMAN_DECISIONS),
    note: z
      .string()
      .trim()
      .max(500)
      .optional()
      .transform((value) => (value === "" ? undefined : value)),
  })
  .strict();
const uuidSchema = z.uuid();
const MAX_BODY_BYTES = 4 * 1024;

/**
 * POST /api/cleanups/[id]/decision  { decision: "confirmed" | "disagreed", note? }
 * The responder confirms or disputes the AI verdict. The state machine picks the next
 * status; one database function applies it with the audit row and points.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/cleanups/[id]/decision">): Promise<Response> {
  try {
    const access = await requireCaller(request, WORKER_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const { caller } = access;
    const { id } = await ctx.params;
    if (!uuidSchema.safeParse(id).success) {
      return apiError("not_found");
    }
    const contentLength = Number(request.headers.get("content-length"));
    if (!Number.isFinite(contentLength) || contentLength <= 0 || contentLength > MAX_BODY_BYTES) {
      return apiError("invalid_request", "body_size");
    }
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return apiError("invalid_request", "invalid_body");
    }

    const admin = getAdminClient();
    const { data: cleanup, error: loadError } = await admin
      .from("cleanups")
      .select("id, responder_id, ai_verdict, decided_at, spots(status)")
      .eq("id", id)
      .maybeSingle();
    if (loadError) {
      return serverError("decision load cleanup", loadError);
    }
    // Same answer for "missing" and "someone else's", so ids cannot be probed.
    if (!cleanup || (cleanup.responder_id !== caller.userId && !REVIEW_ROLES.includes(caller.role))) {
      return apiError("not_found");
    }
    if (cleanup.decided_at) {
      return apiError("conflict", "already_decided");
    }
    const verdict = z.enum(CLEANUP_VERDICTS).safeParse(cleanup.ai_verdict);
    const spotRelation = cleanup.spots as unknown as { status: string } | { status: string }[] | null;
    const spotStatus = z.enum(SPOT_STATUSES).safeParse(Array.isArray(spotRelation) ? spotRelation[0]?.status : spotRelation?.status);
    if (!verdict.success || !spotStatus.success) {
      return serverError("decision bad stored state", new Error(`cleanup ${id}`));
    }
    const decision = planDecision(spotStatus.data, verdict.data, parsed.data.decision);
    if (!decision.ok) {
      return apiError("conflict", "wrong_status");
    }
    const { plan } = decision;

    const { data: outcome, error: decideError } = await admin.rpc("decide_cleanup", {
      p_cleanup_id: id,
      p_actor_id: caller.userId,
      p_is_admin: REVIEW_ROLES.includes(caller.role),
      p_decision: parsed.data.decision,
      p_note: parsed.data.note ?? null,
      p_to_status: plan.toStatus,
      p_responder_points: plan.responderPoints,
      p_reporter_points: plan.reporterPoints,
    });
    if (decideError) {
      return serverError("decide_cleanup", decideError);
    }
    switch (outcome) {
      case "ok":
        return Response.json({ status: plan.toStatus, isVerifiedClean: plan.isVerifiedClean, pointsAwarded: plan.responderPoints });
      case "not_found":
      case "forbidden":
        return apiError("not_found");
      case "already_decided":
      case "wrong_status":
        return apiError("conflict", String(outcome));
      default:
        return serverError("decide_cleanup outcome", new Error(String(outcome)));
    }
  } catch (error) {
    return serverError("POST /api/cleanups/[id]/decision", error);
  }
}
