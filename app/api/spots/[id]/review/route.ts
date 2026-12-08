import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { REVIEW_ROLES } from "@/lib/auth/roles";
import { requireCaller } from "@/lib/server/auth";
import { apiError, readJsonBody, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";
import { reviewBodySchema, superviseOutcome } from "@/lib/supervise/supervise";

const MAX_BODY_BYTES = 256;

/** POST /api/spots/[id]/review { action: approve | flag | unflag | reopen }: worker admins and admins; audited in SQL. */
export async function POST(request: Request, ctx: RouteContext<"/api/spots/[id]/review">): Promise<Response> {
  try {
    const access = await requireCaller(request, REVIEW_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success) {
      return apiError("not_found");
    }
    const body = await readJsonBody(request, reviewBodySchema, MAX_BODY_BYTES);
    if (!body.ok) {
      return body.response;
    }
    const { data, error } = await getAdminClient().rpc("review_spot", { p_spot: id, p_action: body.data.action, p_actor: access.caller.userId });
    if (error) {
      return serverError("review_spot", error);
    }
    const outcome = superviseOutcome(data);
    return outcome.ok ? Response.json({ ok: true }) : apiError(outcome.code, outcome.detail);
  } catch (error) {
    unstable_rethrow(error);
    return serverError("POST /api/spots/[id]/review", error);
  }
}
