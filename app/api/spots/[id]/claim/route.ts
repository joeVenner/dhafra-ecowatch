import { z } from "zod";
import { transition } from "@/lib/rules/state";
import type { SpotStatus } from "@/lib/rules/types";
import { REVIEW_ROLES, WORKER_ROLES } from "@/lib/auth/roles";
import { requireCaller } from "@/lib/server/auth";
import { apiError, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({ action: z.enum(["claim", "release"]) }).strict();
const uuidSchema = z.uuid();
const MAX_BODY_BYTES = 1024;

/**
 * POST /api/spots/[id]/claim  { action: "claim" | "release" }
 * The change and its audit row are written together by one database function, and only
 * if the spot is still as we read it, so two responders tapping "claim" cannot both win.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/spots/[id]/claim">): Promise<Response> {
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
    const { action } = parsed.data;

    const admin = getAdminClient();
    const { data: spot, error: loadError } = await admin.from("spots").select("id, status, claimed_by").eq("id", id).maybeSingle();
    if (loadError) {
      return serverError("claim load spot", loadError);
    }
    if (!spot) {
      return apiError("not_found");
    }
    const from = spot.status as SpotStatus;
    const result = transition(from, { type: action });
    if (!result.ok) {
      return apiError("conflict", "wrong_status");
    }
    if (action === "release" && spot.claimed_by !== caller.userId && !REVIEW_ROLES.includes(caller.role)) {
      return apiError("forbidden", "not_your_claim");
    }

    // Claim requires no current claimant; release requires the claimant we just checked.
    const { data: isApplied, error: changeError } = await admin.rpc("apply_spot_change", {
      p_spot_id: id,
      p_actor_id: caller.userId,
      p_from_status: from,
      p_to_status: result.to,
      p_expected_claimed_by: action === "claim" ? null : spot.claimed_by,
      p_new_claimed_by: action === "claim" ? caller.userId : null,
      p_note: action,
    });
    if (changeError) {
      return serverError("apply_spot_change", changeError);
    }
    if (isApplied !== true) {
      // Someone else changed the spot between our read and write.
      return apiError("conflict", "changed_meanwhile");
    }
    return Response.json({ id, status: result.to });
  } catch (error) {
    return serverError("POST /api/spots/[id]/claim", error);
  }
}
