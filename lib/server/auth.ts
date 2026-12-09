import "server-only";
import { isTestLogin } from "@/lib/admin/test-accounts";
import { isRole, REVIEW_ROLES, type Role } from "@/lib/auth/roles";
import { apiError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

export type { Role } from "@/lib/auth/roles";

/**
 * Identifies the caller from the Supabase access token in the Authorization header.
 * Reporters may hold anonymous sessions; staff are profiles with a raised role.
 * Roles are read from the database, never trusted from the client.
 */
export interface Caller {
  readonly userId: string;
  readonly role: Role;
  readonly isDisabled: boolean;
  readonly isAnonymous: boolean;
  /** Set for staff and optional reporter accounts; null for anonymous sessions. */
  readonly email: string | null;
  /** One of the shared test logins shown on the sign-in page (lib/admin/test-accounts.ts). */
  readonly isTestLogin: boolean;
}

const BEARER_PREFIX = "Bearer ";

/** Module-private: routes must use requireCaller, which also refuses disabled accounts. */
async function getCaller(request: Request): Promise<Caller | null> {
  const header = request.headers.get("authorization");
  if (!header?.startsWith(BEARER_PREFIX)) {
    return null;
  }
  const token = header.slice(BEARER_PREFIX.length).trim();
  if (token === "") {
    return null;
  }
  const admin = getAdminClient();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) {
    return null;
  }
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("role, is_disabled")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profileError) {
    throw new Error(`Failed to load profile: ${profileError.message}`);
  }
  // The auth trigger creates profiles; a missing one means the user was deleted mid-request.
  if (!profile) {
    return null;
  }
  if (!isRole(profile.role)) {
    throw new Error(`Unknown role in profile ${data.user.id}`);
  }
  return {
    userId: data.user.id,
    role: profile.role,
    isDisabled: profile.is_disabled === true,
    isAnonymous: data.user.is_anonymous === true,
    email: data.user.email ?? null,
    isTestLogin: isTestLogin(data.user.app_metadata),
  };
}

export type CallerResult = { readonly ok: true; readonly caller: Caller } | { readonly ok: false; readonly response: Response };

/**
 * The one access check for API routes: 401 without a valid session, 403 for a disabled
 * account, an anonymous session holding a review role, or a role outside `allowed`. Omit `allowed` for routes any signed-in person may use.
 */
export async function requireCaller(request: Request, allowed?: readonly Role[]): Promise<CallerResult> {
  const caller = await getCaller(request);
  if (!caller) {
    return { ok: false, response: apiError("unauthorized") };
  }
  if (caller.isDisabled) {
    return { ok: false, response: apiError("forbidden", "account_disabled") };
  }
  // Review powers need a real staff account: an anonymous browser session can be re-created at will.
  if (caller.isAnonymous && REVIEW_ROLES.includes(caller.role)) {
    return { ok: false, response: apiError("forbidden", "staff_account_required") };
  }
  if (allowed && !allowed.includes(caller.role)) {
    return { ok: false, response: apiError("forbidden") };
  }
  return { ok: true, caller };
}
