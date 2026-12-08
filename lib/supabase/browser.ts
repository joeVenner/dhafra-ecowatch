"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { saveAccountFailure, type SaveAccountFailure, type SaveAccountInput } from "@/lib/me/account";

/**
 * Browser Supabase client, used only to hold the session: anonymous for reporters,
 * email + password for staff and optional reporter accounts.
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

export type SignInResult =
  | { readonly ok: true; readonly token: string }
  | { readonly ok: false; readonly reason: "invalid_credentials" | "rate_limited" | "network" };

/**
 * Signs in with email and password, replacing any anonymous session in this browser.
 * Supabase rate-limits password attempts per IP on its side.
 */
export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  try {
    const { data, error } = await getBrowserClient().auth.signInWithPassword({ email, password });
    if (error?.status === 429) {
      return { ok: false, reason: "rate_limited" };
    }
    if (error || !data.session) {
      return { ok: false, reason: "invalid_credentials" };
    }
    return { ok: true, token: data.session.access_token };
  } catch (error) {
    console.warn("Password sign-in failed", error);
    return { ok: false, reason: "network" };
  }
}

export type SaveAccountResult =
  | { readonly ok: true; readonly needsConfirmation: boolean }
  | { readonly ok: false; readonly reason: SaveAccountFailure };

/**
 * Turns this browser's anonymous session into an email + password account **in place**:
 * same user id, so reports and points stay. Starts an anonymous session first if there is none.
 * Refuses to touch a session that already has an email (that would change someone's login).
 * With email confirmation off (our setting) the email applies at once; if it is on, Supabase
 * only stages it, and the caller is told to check their email.
 */
export async function saveAnonymousAccount(input: SaveAccountInput): Promise<SaveAccountResult> {
  try {
    const supabase = getBrowserClient();
    await getAccessToken();
    const { data: current } = await supabase.auth.getUser();
    if (!current.user?.is_anonymous) {
      return { ok: false, reason: "already_named" };
    }
    const { data, error } = await supabase.auth.updateUser({ email: input.email, password: input.password });
    if (error) {
      return { ok: false, reason: saveAccountFailure(error) };
    }
    // A fresh token carries the new (non-anonymous) claims for our API routes.
    const { error: refreshError } = await supabase.auth.refreshSession();
    if (refreshError) {
      console.warn("Session refresh after saving the account failed", refreshError);
    }
    // With confirmations on, Supabase stages the address in new_email and leaves email empty.
    return { ok: true, needsConfirmation: !data.user?.email && Boolean(data.user?.new_email) };
  } catch (error) {
    console.warn("Saving the account failed", error);
    return { ok: false, reason: "network" };
  }
}

/** Ends this browser's session only (other devices stay signed in). */
export async function signOut(): Promise<void> {
  const { error } = await getBrowserClient().auth.signOut({ scope: "local" });
  if (error) {
    console.warn("Sign-out failed", error);
  }
}

/** Calls `listener` whenever this browser signs in or out (any tab). Returns an unsubscribe function. */
export function onSessionChange(listener: () => void): () => void {
  const { data } = getBrowserClient().auth.onAuthStateChange((event) => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
      listener();
    }
  });
  return () => data.subscription.unsubscribe();
}
