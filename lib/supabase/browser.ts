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

/**
 * The current access token if this browser already has a session, else null.
 * Never signs in: just looking at a page must not create an account.
 */
export async function getExistingAccessToken(): Promise<string | null> {
  const { data } = await getBrowserClient().auth.getSession();
  return data.session?.access_token ?? null;
}

let pendingSignIn: Promise<string> | null = null;

const SIGN_IN_LOCK = "dhafra-anonymous-sign-in";

async function signInOnce(supabase: SupabaseClient): Promise<string> {
  // Another tab may be signing in at the same moment: take a cross-tab lock and check
  // again for a session (shared via localStorage) before creating a new anonymous user.
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(SIGN_IN_LOCK, async () => {
      const { data } = await supabase.auth.getSession();
      return data.session ? data.session.access_token : createAnonymousSession(supabase);
    });
  }
  return createAnonymousSession(supabase);
}

async function createAnonymousSession(supabase: SupabaseClient): Promise<string> {
  const { data: signedIn, error } = await supabase.auth.signInAnonymously();
  if (error || !signedIn.session) {
    throw new Error(`Anonymous sign-in failed: ${error?.message ?? "no session"}`);
  }
  return signedIn.session.access_token;
}

/**
 * Returns a valid access token, signing in anonymously on first use.
 * Concurrent first calls share one sign-in; otherwise each would create its own
 * anonymous user, splitting one person's reports and points across accounts.
 */
export async function getAccessToken(): Promise<string> {
  const supabase = getBrowserClient();
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    return data.session.access_token;
  }
  pendingSignIn ??= signInOnce(supabase).finally(() => {
    pendingSignIn = null;
  });
  return pendingSignIn;
}
