import { z } from "zod";
import { changeAccountSchema, changeOutcome } from "@/lib/admin/accounts";
import { isTestLogin } from "@/lib/admin/test-accounts";
import { ADMIN_ROLES } from "@/lib/auth/roles";
import { requireCaller } from "@/lib/server/auth";
import { apiError, readJsonBody, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

const uuidSchema = z.uuid();
const MAX_BODY_BYTES = 512;

/**
 * PATCH /api/admin/accounts/[id] { role?, isDisabled? }: changes one account. The database
 * function refuses changes to yourself and losing the last active admin, and audits each change.
 */
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/accounts/[id]">): Promise<Response> {
  try {
    const access = await requireCaller(request, ADMIN_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const { id } = await ctx.params;
    if (!uuidSchema.safeParse(id).success) {
      return apiError("not_found");
    }
    const body = await readJsonBody(request, changeAccountSchema, MAX_BODY_BYTES);
    if (!body.ok) {
      return body.response;
    }
    // A shared test admin may only change other test accounts, so it can never lock out a real admin.
    if (access.caller.isTestLogin) {
      const { data: subject, error: subjectError } = await getAdminClient().auth.admin.getUserById(id);
      if (subjectError || !subject.user || !isTestLogin(subject.user.app_metadata)) {
        return apiError("forbidden", "test_login_limit");
      }
    }
    const { data, error } = await getAdminClient().rpc("admin_change_account", {
      p_subject: id,
      p_actor: access.caller.userId,
      p_role: body.data.role ?? null,
      p_disabled: body.data.isDisabled ?? null,
      p_note: "admin panel",
    });
    if (error) {
      return serverError("admin_change_account", error);
    }
    const outcome = changeOutcome(data);
    if (!outcome.ok) {
      return apiError(outcome.code, outcome.detail);
    }
    if (body.data.isDisabled !== undefined) {
      // Also ban (or unban) the sign-in itself, so a disabled person cannot even refresh a session.
      // The profile flag stays the authority: every API route checks it.
      const { error: banError } = await getAdminClient().auth.admin.updateUserById(id, { ban_duration: body.data.isDisabled ? "876000h" : "none" });
      if (banError) {
        console.warn("[api] account flag changed but auth ban not updated", id, banError);
      }
    }
    return Response.json({ ok: true });
  } catch (error) {
    return serverError("PATCH /api/admin/accounts/[id]", error);
  }
}
