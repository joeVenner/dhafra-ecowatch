import { expect, test } from "@playwright/test";
import { adminClient, bearer, createStaff, newPerson } from "./helpers";

interface DemoLogin {
  readonly role: "responder" | "supervisor" | "admin";
  readonly email: string;
  readonly password: string;
}

// scripts/e2e.mjs gives the test server these logins; this spec creates the matching accounts.
const logins: readonly DemoLogin[] = JSON.parse(process.env.DEMO_LOGINS ?? "[]");

test.beforeAll(async () => {
  expect(logins).toHaveLength(3);
  const db = adminClient();
  for (const login of logins) {
    const { data, error } = await db.auth.admin.createUser({
      email: login.email,
      password: login.password,
      email_confirm: true,
      app_metadata: { staff_provisioned: true, test_login: true },
    });
    if (error && error.code !== "email_exists") {
      throw new Error(`Could not create ${login.role}: ${error.message}`);
    }
    if (data.user) {
      const { error: roleError } = await db.from("profiles").update({ role: login.role }).eq("id", data.user.id);
      if (roleError) {
        throw new Error(`Could not set role ${login.role}: ${roleError.message}`);
      }
    }
  }
});

test("the sign-in page offers a test login for every staff role, and each one works", async ({ browser }) => {
  const landings: readonly { readonly name: string; readonly url: RegExp; readonly menuItems: number }[] = [
    { name: "Try as Worker", url: /\/console\/work$/, menuItems: 3 },
    { name: "Try as Worker admin", url: /\/console$/, menuItems: 6 },
    { name: "Try as Admin", url: /\/console$/, menuItems: 8 },
  ];
  for (const [index, landing] of landings.entries()) {
    const { context, page } = await newPerson(browser);
    await page.goto("/login");
    const tests = page.getByRole("region", { name: "Test accounts" });
    await expect(tests.getByRole("listitem")).toHaveCount(3);
    // The login is shown in full, then one tap signs in with it.
    await expect(tests).toContainText(logins[index]?.email ?? "missing");
    await tests.getByRole("button", { name: landing.name, exact: true }).click();
    await expect(page).toHaveURL(landing.url);
    await expect(page.getByRole("navigation", { name: "Console menu" }).first().getByRole("link")).toHaveCount(landing.menuItems);
    await context.close();
  }
});

test("the shared test admin cannot add accounts, change a real account, or read other people's emails", async ({ request }) => {
  const owner = await createStaff("admin");
  const testAdmin = logins.find((login) => login.role === "admin");
  const testWorker = logins.find((login) => login.role === "responder");
  expect(testAdmin && testWorker).toBeTruthy();
  const anonKey = process.env.E2E_ANON_KEY ?? "";
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(process.env.E2E_SUPABASE_URL ?? "", anonKey, { auth: { persistSession: false } });
  const { data: session } = await client.auth.signInWithPassword({ email: testAdmin?.email ?? "", password: testAdmin?.password ?? "" });
  const token = session.session?.access_token ?? "";

  const created = await request.post("/api/admin/accounts", { headers: bearer(token), data: { email: "backdoor@example.test", password: "x".repeat(16), role: "admin" } });
  expect(created.status()).toBe(403);
  expect(await created.json()).toMatchObject({ detail: "test_login_limit" });

  const lockout = await request.patch(`/api/admin/accounts/${owner.userId}`, { headers: bearer(token), data: { isDisabled: true } });
  expect(lockout.status()).toBe(403);

  // Other test accounts can still be changed, so testers can try the controls.
  const list = (await (await request.get("/api/admin/accounts", { headers: bearer(token) })).json()) as { accounts: { id: string; email: string | null }[] };
  const workerRow = list.accounts.find((account) => account.email === testWorker?.email);
  expect(workerRow).toBeTruthy();
  const change = await request.patch(`/api/admin/accounts/${workerRow?.id}`, { headers: bearer(token), data: { role: "responder" } });
  expect(change.status()).toBe(200);

  // Real people's emails are masked for test logins, shown in full for real admins.
  expect(list.accounts.find((account) => account.id === owner.userId)?.email).toMatch(/^e\*\*\*@example\.test$/);
  const real = (await (await request.get("/api/admin/accounts", { headers: bearer(owner.token) })).json()) as { accounts: { id: string; email: string | null }[] };
  expect(real.accounts.find((account) => account.id === owner.userId)?.email).toBe(owner.email);

  // The same on the Assign page's team list: a real worker's email is masked for the test admin.
  const realWorker = await createStaff("responder");
  const team = (await (await request.get("/api/supervise", { headers: bearer(token) })).json()) as { team: { id: string; email: string | null }[] };
  expect(team.team.find((member) => member.id === realWorker.userId)?.email).toMatch(/^e\*\*\*@example\.test$/);
});
