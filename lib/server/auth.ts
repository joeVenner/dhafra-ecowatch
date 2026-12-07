import "server-only";
import { getAdminClient } from "@/lib/supabase/admin";

/**
 * Identifies the caller from the Supabase access token in the Authorization header.
 * Reporters hold anonymous sessions; responders and admins are profiles with a
 * raised role. Roles are read from the database, never trusted from the client.
 */

export type Role = "reporter" | "responder" | "admin";

export interface Caller {
  readonly userId: string;
  readonly role: Role;
}

const BEARER_PREFIX = "Bearer ";

export async function getCaller(request: Request): Promise<Caller | null> {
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
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profileError) {
    throw new Error(`Failed to load profile: ${profileError.message}`);
  }
  // The auth trigger creates profiles; a missing one means the user was deleted mid-request.
  if (!profile) {
    return null;
  }
  return { userId: data.user.id, role: profile.role as Role };
}

export function hasRole(caller: Caller, allowed: readonly Role[]): boolean {
  return allowed.includes(caller.role);
}
