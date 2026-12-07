import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getServerConfig } from "@/lib/server/config";

/**
 * Service-role client. Bypasses RLS, so it is used only in server routes,
 * after the route has checked the caller's identity and role.
 */

let admin: SupabaseClient | null = null;

export function getAdminClient(): SupabaseClient {
  if (admin) {
    return admin;
  }
  const config = getServerConfig();
  admin = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}
