import { INVITE_ATTEMPTS_GLOBAL_PER_HOUR, INVITE_ATTEMPTS_PER_HOUR, inviteCodeMatches, isInviteCodeStrong, redeemBodySchema } from "@/lib/responders/invite";
import { requireCaller } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import { apiError, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

const MAX_BODY_BYTES = 2 * 1024;

/**
 * POST /api/responder/redeem: an anonymous user redeems the responder invite code.
 * The role change happens only on the server, after a rate-limited constant-time check.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const access = await requireCaller(request);
    if (!access.ok) {
      return access.response;
    }
    const { caller } = access;
    const contentLength = Number(request.headers.get("content-length"));
    if (!Number.isFinite(contentLength) || contentLength <= 0 || contentLength > MAX_BODY_BYTES) {
      return apiError("invalid_request", "body_size");
    }
    const parsed = redeemBodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return apiError("invalid_request", "invalid_body");
    }
    if (caller.role !== "reporter") {
      return Response.json({ role: caller.role });
    }

    const configuredCode = getServerConfig().responderInviteCode;
    if (!isInviteCodeStrong(configuredCode)) {
      console.error("[api] RESPONDER_INVITE_CODE is unset or shorter than the minimum; responder sign-in disabled");
      return apiError("forbidden", "sign_in_disabled");
    }

    const admin = getAdminClient();
    const { data: reservation, error: reserveError } = await admin.rpc("reserve_invite_attempt", {
      p_user_id: caller.userId,
      p_hourly_limit: INVITE_ATTEMPTS_PER_HOUR,
      p_global_hourly_limit: INVITE_ATTEMPTS_GLOBAL_PER_HOUR,
    });
    if (reserveError) {
      return serverError("reserve_invite_attempt", reserveError);
    }
    if (reservation !== "ok") {
      return apiError("rate_limited", reservation === "global_limit" ? "global_limit" : "user_limit");
    }

    if (!inviteCodeMatches(parsed.data.code, configuredCode)) {
      return apiError("forbidden", "wrong_code");
    }

    const { data: role, error: promoteError } = await admin.rpc("promote_to_responder", {
      p_user_id: caller.userId,
      p_nickname: parsed.data.nickname ?? null,
    });
    if (promoteError || typeof role !== "string") {
      return serverError("promote_to_responder", promoteError ?? new Error("profile missing"));
    }
    return Response.json({ role });
  } catch (error) {
    return serverError("POST /api/responder/redeem", error);
  }
}
