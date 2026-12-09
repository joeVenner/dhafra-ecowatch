import { expect, test } from "@playwright/test";
import { adminClient, newPerson } from "./helpers";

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
    const { data, error } = await db.auth.admin.createUser({ email: login.email, password: login.password, email_confirm: true, app_metadata: { staff_provisioned: true } });
    if (error && error.code !== "email_exists") {
      throw new Error(`Could not create ${login.role}: ${error.message}`);
    }
    if (data.user) {
      await db.from("profiles").update({ role: login.role }).eq("id", data.user.id);
    }
  }
});

test("the sign-in page offers a test login for every staff role, and each one works", async ({ browser }) => {
  const landings: readonly { readonly name: string; readonly url: RegExp; readonly menuItems: number }[] = [
    { name: "Try as Worker", url: /\/console\/work$/, menuItems: 3 },
    { name: "Try as Worker admin", url: /\/console$/, menuItems: 7 },
    { name: "Try as Admin", url: /\/console$/, menuItems: 9 },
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
