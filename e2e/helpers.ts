import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

/** Service-role client for assertions on the LOCAL database only (see scripts/e2e.mjs). */
export function adminClient(): SupabaseClient {
  const url = process.env.E2E_SUPABASE_URL;
  const key = process.env.E2E_SERVICE_ROLE_KEY;
  if (!url || !key || !/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
    throw new Error("E2E tests need the local Supabase env; run them with npm run test:e2e");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

/** A fresh person: own browser context, so their own anonymous Supabase session. English UI. */
export async function newPerson(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  await context.addInitScript(() => window.localStorage.setItem("dhafra.language", "en"));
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
