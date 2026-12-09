import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

/** True only for http(s) URLs whose host is this machine (parsed, so "localhost@evil" fails). */
function isLocalUrl(value: string): boolean {
  try {
    const { protocol, hostname, username, password } = new URL(value);
    return (protocol === "http:" || protocol === "https:") && !username && !password && ["127.0.0.1", "localhost"].includes(hostname);
  } catch {
    return false;
  }
}

/** Service-role client for assertions on the LOCAL database only (see scripts/e2e.mjs). */
export function adminClient(): SupabaseClient {
  const url = process.env.E2E_SUPABASE_URL;
  const key = process.env.E2E_SERVICE_ROLE_KEY;
  if (!url || !key || !isLocalUrl(url)) {
    throw new Error("E2E tests need the local Supabase env; run them with npm run test:e2e");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

/**
 * A fresh person: own browser context, so their own anonymous Supabase session. English UI.
 * Onboarding is marked as seen unless a test asks for a true first visit.
 */
export async function newPerson(
  browser: Browser,
  options: { readonly isFirstVisit?: boolean; readonly location?: { readonly latitude: number; readonly longitude: number; readonly accuracy: number } } = {},
): Promise<{ context: BrowserContext; page: Page }> {
  // A spec that leaves spots open passes its own location, so it never merges into other specs' spots.
  const context = await browser.newContext(options.location ? { geolocation: options.location } : {});
  await context.addInitScript(() => window.localStorage.setItem("dhafra.language", "en"));
  if (!options.isFirstVisit) {
    await context.addInitScript(() => window.localStorage.setItem("dhafra.onboarding.done", "1"));
  }
  const page = await context.newPage();
  return { context, page };
}

/** Reads the caller's access token from the page, for direct API checks. */
export async function accessToken(page: Page): Promise<string> {
  const token = await page.evaluate(() => {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index) ?? "";
      if (key.endsWith("-auth-token")) {
        const value = JSON.parse(window.localStorage.getItem(key) ?? "{}") as { access_token?: string };
        return value.access_token ?? null;
      }
    }
    return null;
  });
  if (!token) {
    throw new Error("No Supabase session in this page");
  }
  return token;
}

/** The Supabase user id behind a page's session. */
export async function userIdOf(page: Page): Promise<string> {
  const { data, error } = await adminClient().auth.getUser(await accessToken(page));
  if (error || !data.user) {
    throw new Error("Could not resolve the page's user");
  }
  return data.user.id;
}

/** The spot holding this user's newest report (scopes assertions to the test's own data). */
export async function spotOfReporter(reporterId: string): Promise<string> {
  const { data, error } = await adminClient()
    .from("reports")
    .select("spot_id")
    .eq("reporter_id", reporterId)
    .not("spot_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  if (error || !data?.spot_id) {
    throw new Error("Reporter has no confirmed report");
  }
  return data.spot_id as string;
}

/** Reports a spot through the real UI with the fake camera and demo AI. */
export async function reportSpot(page: Page): Promise<void> {
  await page.goto("/report");
  const capture = page.getByRole("button", { name: "Take photo" });
  await expect(capture).toBeEnabled({ timeout: 60_000 });
  await capture.click();
  await page.getByRole("button", { name: "Correct" }).click();
  await expect(page.getByRole("heading", { name: "Thank you!" })).toBeVisible({ timeout: 60_000 });
}

export type StaffRole = "responder" | "supervisor" | "admin";

export interface StaffAccount {
  readonly userId: string;
  readonly email: string;
  readonly password: string;
  readonly token: string;
}

/**
 * Creates a signed-in staff account in the LOCAL database (as an admin would) and returns its
 * access token. Credentials are random test values that exist only in the local test database.
 */
export async function createStaff(role: StaffRole): Promise<StaffAccount> {
  const db = adminClient();
  const email = `e2e-${role}-${randomBytes(6).toString("hex")}@example.test`;
  const password = randomBytes(18).toString("base64url");
  const { data: created, error: createError } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (createError || !created.user) {
    throw new Error(`Could not create ${role}: ${createError?.message ?? "no user"}`);
  }
  const { error: roleError } = await db.from("profiles").update({ role }).eq("id", created.user.id);
  if (roleError) {
    throw new Error(`Could not set role ${role}: ${roleError.message}`);
  }
  const anonKey = process.env.E2E_ANON_KEY;
  if (!anonKey) {
    throw new Error("E2E_ANON_KEY missing; run with npm run test:e2e");
  }
  const client = createClient(process.env.E2E_SUPABASE_URL ?? "", anonKey, { auth: { persistSession: false } });
  const { data: session, error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError || !session.session) {
    throw new Error(`Could not sign in ${role}: ${signInError?.message ?? "no session"}`);
  }
  return { userId: created.user.id, email, password, token: session.session.access_token };
}

export function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}
