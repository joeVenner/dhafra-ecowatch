import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { bearer, createStaff, newPerson } from "./helpers";

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function tokenFor(email: string, password: string): Promise<string | null> {
  const client = createClient(process.env.E2E_SUPABASE_URL ?? "", process.env.E2E_ANON_KEY ?? "", { auth: { persistSession: false } });
  const { data } = await client.auth.signInWithPassword({ email, password });
  return data.session?.access_token ?? null;
}

test("an admin creates, promotes and disables a staff account", async ({ browser, request }) => {
  const admin = await createStaff("admin");
  const { page } = await newPerson(browser);
  await signIn(page, admin.email, admin.password);
  await expect(page).toHaveURL(/\/console$/);
  await expect(page.getByRole("region", { name: "At a glance" }).getByText("Open spots")).toBeVisible();

  // Accounts live in their own console section, one tap from the menu.
  const menu = page.getByRole("navigation", { name: "Console menu" });
  await menu.getByRole("link", { name: "Accounts" }).click();
  await expect(page.getByRole("heading", { name: "Accounts", level: 1 })).toBeVisible();

  // Create a worker with a generated temporary password.
  const email = `new-worker-${Date.now()}@example.test`;
  // The form folds away until asked for; opening it focuses the email field.
  const addToggle = page.getByRole("button", { name: "Add staff member" });
  await expect(addToggle).toHaveAttribute("aria-expanded", "false");
  await addToggle.click();
  const form = page.getByRole("region", { name: "Add a staff account" });
  await expect(form.getByLabel("Email")).toBeFocused();
  await form.getByLabel("Email").fill(email);
  await form.getByRole("button", { name: "Generate" }).click();
  const password = await form.getByLabel("Temporary password").inputValue();
  expect(password).toHaveLength(16);
  await form.getByRole("button", { name: "Create account" }).click();
  await expect(form.getByRole("status")).toContainText(email);
  await expect(form.getByRole("status")).toContainText(password);
  await expect(form.getByLabel("Temporary password")).toHaveValue("");

  // The new worker can sign in with it.
  const workerToken = await tokenFor(email, password);
  expect(workerToken).not.toBeNull();
  expect(await (await request.get("/api/me", { headers: bearer(workerToken ?? "") })).json()).toMatchObject({ role: "responder" });

  // Search narrows the list to the new account; the count says so.
  await page.getByLabel("Search by email or name").fill(email);
  await expect(page.getByRole("region", { name: "Accounts" }).getByText(/^Showing 1 of \d+$/)).toBeVisible();
  await expect(page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: email }) })).toHaveCount(1);

  // With the Worker filter on, a disabled worker no longer matches it, but the row stays
  // (with its warning) until the filter or search changes.
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: /^Worker \d/ }).click();

  // Disabling takes two taps and warns about the shared invite code.
  const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: email }) });
  await row.getByRole("button", { name: "Disable" }).click();
  await row.getByRole("button", { name: "Tap again to disable" }).click();
  const updated = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: email }) });
  await expect(updated.getByText("Disabled", { exact: true })).toBeVisible();
  // Refused either by the sign-in ban (401) or the disabled flag (403).
  expect([401, 403]).toContain((await request.get("/api/me", { headers: bearer(workerToken ?? "") })).status());

  // Re-enable and promote to worker admin.
  await expect(updated.getByRole("status")).toHaveText("This person may know the worker invite code: change it in Vercel and redeploy.");
  await updated.getByRole("button", { name: "Enable" }).click();
  await expect(updated.getByText("Active", { exact: true })).toBeVisible();
  await updated.getByLabel("Role").selectOption("supervisor");
  await updated.getByRole("button", { name: "Change role" }).click();
  await expect(page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: email }) }).locator("span", { hasText: /^Worker admin$/ })).toBeVisible();
  expect(await (await request.get("/api/me", { headers: bearer(workerToken ?? "") })).json()).toMatchObject({ role: "supervisor" });

  // Filters are toggle buttons; "All" brings every account back.
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: /^All/ }).click();
  await expect(page.getByRole("group", { name: "Show" }).getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Search by email or name").fill("");

  // Your own row has no controls.
  const selfRow = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: admin.email }) });
  await expect(selfRow.getByRole("button")).toHaveCount(0);

  // Every change is in the activity feed.
  await menu.getByRole("link", { name: "Activity" }).click();
  const feed = page.getByRole("region", { name: "Recent activity" });
  // Emails are wrapped in Unicode isolate marks for right-to-left text.
  await expect(feed.getByText(`Role of \u2066${email}\u2069: Worker → Worker admin`)).toBeVisible();
  await expect(feed.getByText(`\u2066${email}\u2069: Disabled`)).toBeVisible();
});

test("only admins manage accounts, and never their own", async ({ request }) => {
  const admin = await createStaff("admin");
  const supervisor = await createStaff("supervisor");

  expect((await request.get("/api/admin/accounts", { headers: bearer(supervisor.token) })).status()).toBe(403);
  expect((await request.get("/api/admin/overview", { headers: bearer(supervisor.token) })).status()).toBe(403);
  expect((await request.get("/api/admin/accounts")).status()).toBe(401);
  const sneaky = await request.post("/api/admin/accounts", {
    headers: bearer(supervisor.token),
    data: { email: "x@example.test", password: "x".repeat(16), role: "admin" },
  });
  expect(sneaky.status()).toBe(403);

  const self = await request.patch(`/api/admin/accounts/${admin.userId}`, { headers: bearer(admin.token), data: { isDisabled: true } });
  expect(self.status()).toBe(403);
  expect(await self.json()).toMatchObject({ detail: "cannot_change_self" });

  // Staff accounts cannot be created with the reporter role or a short password.
  for (const data of [
    { email: "a@example.test", password: "x".repeat(16), role: "reporter" },
    { email: "b@example.test", password: "short", role: "responder" },
  ]) {
    expect((await request.post("/api/admin/accounts", { headers: bearer(admin.token), data })).status()).toBe(400);
  }

  // A duplicate email is a clear conflict.
  const duplicate = await request.post("/api/admin/accounts", { headers: bearer(admin.token), data: { email: supervisor.email, password: "x".repeat(16), role: "responder" } });
  expect(duplicate.status()).toBe(409);
  expect(await duplicate.json()).toMatchObject({ detail: "email_taken" });
});
