import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { REVIEW_ROLES } from "@/lib/auth/roles";
import { requireCaller } from "@/lib/server/auth";
import { apiError, readJsonBody, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";
import { assignBodySchema, superviseOutcome } from "@/lib/supervise/supervise";

const MAX_BODY_BYTES = 256;

/** POST /api/spots/[id]/assign { assigneeId: uuid | null }: worker admins and admins; audited in SQL. */
export async function POST(request: Request, ctx: RouteContext<"/api/spots/[id]/assign">): Promise<Response> {
  try {
    const access = await requireCaller(request, REVIEW_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success) {
      return apiError("not_found");
    }
    const body = await readJsonBody(request, assignBodySchema, MAX_BODY_BYTES);
    if (!body.ok) {
      return body.response;
    }
    const { data, error } = await getAdminClient().rpc("assign_spot", { p_spot: id, p_assignee: body.data.assigneeId, p_actor: access.caller.userId });
    if (error) {
      return serverError("assign_spot", error);
    }
    const outcome = superviseOutcome(data);
    return outcome.ok ? Response.json({ ok: true }) : apiError(outcome.code, outcome.detail);
  } catch (error) {
    unstable_rethrow(error);
    return serverError("POST /api/spots/[id]/assign", error);
  }
}
