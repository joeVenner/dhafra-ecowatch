"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Browser Supabase client, used only to hold the reporter's anonymous session.
 * All data goes through our API routes; the anon key has no table access.
 */

let client: SupabaseClient | null = null;

function getBrowserClient(): SupabaseClient {
  if (client) {
    return client;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Supabase browser environment is not configured");
  }
  client = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  return client;
}

/** Returns a valid access token, signing in anonymously on first use. */
export async function getAccessToken(): Promise<string> {
  const supabase = getBrowserClient();
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    return data.session.access_token;
  }
  const { data: signedIn, error } = await supabase.auth.signInAnonymously();
  if (error || !signedIn.session) {
    throw new Error(`Anonymous sign-in failed: ${error?.message ?? "no session"}`);
  }
  return signedIn.session.access_token;
}
