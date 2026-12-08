import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { accessToken, adminClient, bearer, createStaff, newPerson, reportSpot, userIdOf } from "./helpers";

test("a reporter saves their anonymous reports into an account and sees them on another phone", async ({ browser, request }) => {
  const phone = await newPerson(browser);
  await reportSpot(phone.page);
  const anonymousId = await userIdOf(phone.page);

  // Home offers to save the reports; /me turns this session into an account in place.
  await phone.page.goto("/");
  await phone.page.getByRole("link", { name: "Save my reports for any phone" }).click();
  await expect(phone.page).toHaveURL(/\/me$/);
  const form = phone.page.getByRole("region", { name: "Save my reports" });
  const email = `reporter-${randomBytes(5).toString("hex")}@example.test`;
  // A test value that exists only in the local test database.
  const password = randomBytes(12).toString("base64url");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Password").fill("short");
  await expect(form.getByRole("button", { name: "Save my reports" })).toHaveAttribute("aria-disabled", "true");
  await form.getByLabel("Password").fill(password);
  await form.getByRole("button", { name: "Save my reports" }).click();
  await expect(phone.page.getByText(`Signed in as ⁦${email}⁩`)).toBeVisible();

  await expect(phone.page.getByRole("main").getByRole("status").first()).toHaveText("Saved. Sign in with this email on any phone to see your reports.");

  // Same user, same points, now named, still only a reporter.
  expect(await userIdOf(phone.page)).toBe(anonymousId);
  const { data: user } = await adminClient().auth.admin.getUserById(anonymousId);
  expect(user.user).toMatchObject({ email, is_anonymous: false });
  expect(await (await request.get("/api/me", { headers: bearer(await accessToken(phone.page)) })).json()).toMatchObject({ role: "reporter", points: 10, isAnonymous: false });
  await expect(phone.page.getByRole("region", { name: "Your reports" }).getByRole("listitem")).toHaveCount(1);

  // An admin cannot promote a self-made account: its email was never verified.
  const admin = await createStaff("admin");
  const promote = await request.patch(`/api/admin/accounts/${anonymousId}`, { headers: bearer(admin.token), data: { role: "responder" } });
  expect(promote.status()).toBe(409);
  expect(await promote.json()).toMatchObject({ detail: "not_provisioned" });

  // A second phone signs in and sees the same reports.
  const other = await newPerson(browser);
  await other.page.goto("/login");
  await other.page.getByLabel("Email").fill(email);
  await other.page.getByLabel("Password").fill(password);
  await other.page.getByRole("button", { name: "Sign in" }).click();
  await expect(other.page).toHaveURL(/\/me$/);
  const reports = other.page.getByRole("region", { name: "Your reports" });
  await expect(reports.locator("p", { hasText: "Your points" })).toContainText("10");
  await expect(reports.getByRole("listitem")).toHaveCount(1);

  // Sign out on that phone.
  await other.page.locator("header").getByRole("button", { name: "Sign out" }).click();
  await expect(other.page).toHaveURL(/\/$/);
  await phone.context.close();
  await other.context.close();
});

test("an email that already has an account is refused", async ({ browser }) => {
  const first = await newPerson(browser);
  await first.page.goto("/me");
  const email = `taken-${randomBytes(5).toString("hex")}@example.test`;
  const password = randomBytes(12).toString("base64url");
  const form = first.page.getByRole("region", { name: "Save my reports" });
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Password").fill(password);
  await form.getByRole("button", { name: "Save my reports" }).click();
  await expect(first.page.getByText(`Signed in as ⁦${email}⁩`)).toBeVisible();

  const second = await newPerson(browser);
  await second.page.goto("/me");
  const secondForm = second.page.getByRole("region", { name: "Save my reports" });
  await secondForm.getByLabel("Email").fill(email);
  await secondForm.getByLabel("Password").fill(password);
  await secondForm.getByRole("button", { name: "Save my reports" }).click();
  await expect(secondForm.getByRole("alert")).toHaveText("An account with this email already exists.");
  await first.context.close();
  await second.context.close();
});
