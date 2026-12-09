import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { createAccountSchema, toAccountEntries, type AccountRow } from "@/lib/admin/accounts";
import { ADMIN_ROLES } from "@/lib/auth/roles";
import { requireCaller } from "@/lib/server/auth";
import { apiError, readJsonBody, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";
import { emailForViewer } from "@/lib/admin/test-accounts";
import { viewerOf } from "@/lib/server/test-login-viewer";

const MAX_BODY_BYTES = 2048;

/** GET /api/admin/accounts: named accounts (staff and reporters with an account). Admins only. */
export async function GET(request: Request): Promise<Response> {
  try {
    await connection();
    const access = await requireCaller(request, ADMIN_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const { data, error } = await getAdminClient().rpc("admin_list_accounts", { p_limit: 500 });
    if (error) {
      return serverError("GET /api/admin/accounts", error);
    }
    const viewer = viewerOf(access.caller);
    const accounts = toAccountEntries((data ?? []) as AccountRow[]).map((account) => ({ ...account, email: emailForViewer(account.email, viewer) }));
    return Response.json({ accounts }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/admin/accounts", error);
  }
}

/**
 * POST /api/admin/accounts { email, password, role, nickname? }: creates a staff account.
 * The admin sets a temporary password and hands it over in person; no email is sent.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const access = await requireCaller(request, ADMIN_ROLES);
    if (!access.ok) {
      return access.response;
    }
    // Shared test logins cannot create accounts: one would outlive a change of the test passwords.
    if (access.caller.isTestLogin) {
      return apiError("forbidden", "test_login_limit");
    }
    const body = await readJsonBody(request, createAccountSchema, MAX_BODY_BYTES);
    if (!body.ok) {
      return body.response;
    }
    const { email, password, role, nickname } = body.data;
    const admin = getAdminClient();

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      // Server-only marker: only provisioned accounts may hold staff roles (see admin_change_account).
      app_metadata: { staff_provisioned: true },
    });
    if (createError || !created.user) {
      if (createError?.code === "email_exists") {
        return apiError("conflict", "email_taken");
      }
      return serverError("create account", createError ?? new Error("no user"));
    }
    const userId = created.user.id;

    const { data: previousRole, error: roleError } = await admin.rpc("set_role_audited", {
      p_subject: userId,
      p_role: role,
      p_actor: access.caller.userId,
      p_note: "account created by admin",
    });
    if (roleError || previousRole === null) {
      // Undo the half-made account so the email can be used again.
      const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
      if (deleteError) {
        console.error("[api] could not remove half-created account", userId, deleteError);
      }
      return serverError("set role on new account", roleError ?? new Error("profile missing"));
    }
    if (nickname) {
      const { error: nicknameError } = await admin.from("profiles").update({ nickname }).eq("id", userId);
      if (nicknameError) {
        console.warn("[api] nickname not saved for new account", userId, nicknameError);
      }
    }
    return Response.json({ id: userId }, { status: 201 });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("POST /api/admin/accounts", error);
  }
}
