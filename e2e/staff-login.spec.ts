import { expect, test, type Page } from "@playwright/test";
import { adminClient, createStaff, newPerson } from "./helpers";

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("staff sign in to their own panel and sign out", async ({ browser }) => {
  const admin = await createStaff("admin");
  const worker = await createStaff("responder");

  // Admin lands on the console overview; the menu lists every section.
  const adminPerson = await newPerson(browser);
  await signIn(adminPerson.page, admin.email, admin.password);
  await expect(adminPerson.page).toHaveURL(/\/console$/);
  await expect(adminPerson.page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
  const adminMenu = adminPerson.page.getByRole("navigation", { name: "Console menu" });
  await expect(adminMenu.getByRole("link")).toHaveCount(8);
  await expect(adminMenu.getByRole("link", { name: "My work" })).toHaveCount(0);
  await expect(adminMenu.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");

  // Signing out returns home and the header offers staff sign-in again.
  await adminPerson.page.getByRole("button", { name: "Sign out" }).click();
  await expect(adminPerson.page).toHaveURL(/\/$/);
  await expect(adminPerson.page.locator("header").getByRole("link", { name: "Staff sign-in" })).toBeVisible();

  // A worker lands on their work list, sees only worker sections and is turned away from admin pages.
  const workerPerson = await newPerson(browser);
  await signIn(workerPerson.page, worker.email, worker.password);
  await expect(workerPerson.page).toHaveURL(/\/console\/work$/);
  await expect(workerPerson.page.getByRole("heading", { name: "My work", level: 1 })).toBeVisible();
  const workerMenu = workerPerson.page.getByRole("navigation", { name: "Console menu" });
  await expect(workerMenu.getByRole("link")).toHaveCount(3);
  await expect(workerMenu.getByRole("link", { name: "Accounts" })).toHaveCount(0);
  // Old panel links still land in the console.
  await workerPerson.page.goto("/admin");
  await expect(workerPerson.page).toHaveURL(/\/console$/);
  await workerPerson.page.goto("/console/accounts");
  await expect(workerPerson.page.getByText("This page is for: Admin.")).toBeVisible();
  await expect(workerPerson.page.getByRole("link", { name: "My panel", exact: true })).toHaveAttribute("href", "/console/work");
});

test("wrong passwords, disabled accounts and visitors are kept out", async ({ browser }) => {
  const worker = await createStaff("responder");
  const person = await newPerson(browser);

  await signIn(person.page, worker.email, "not-the-password");
  await expect(person.page.getByRole("main").getByRole("alert")).toHaveText("Email or password is wrong.");

  const { error } = await adminClient().from("profiles").update({ is_disabled: true }).eq("id", worker.userId);
  expect(error).toBeNull();
  await signIn(person.page, worker.email, worker.password);
  await expect(person.page.getByRole("main").getByRole("alert")).toHaveText("This account is disabled. Ask an admin.");
  // The refused account is not left signed in.
  await person.page.goto("/");
  await expect(person.page.locator("header").getByRole("link", { name: "Staff sign-in" })).toBeVisible();

  // A visitor without an account sees who a panel is for and a sign-in link, never the panel.
  const visitor = await newPerson(browser);
  await visitor.page.goto("/supervise");
  await expect(visitor.page).toHaveURL(/\/console\/review$/);
  await expect(visitor.page.getByText("This page is for: Worker admin, Admin.")).toBeVisible();
  await expect(visitor.page.getByRole("main").getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(visitor.page.getByRole("heading", { name: "Review", level: 1 })).toHaveCount(0);
  await expect(visitor.page.getByRole("navigation", { name: "Console menu" }).getByRole("link")).toHaveCount(0);
});
