import { expect, test } from "@playwright/test";
import { newPerson } from "./helpers";

test("a first visit shows skippable onboarding without blocking the report button", async ({ browser }) => {
  const { page } = await newPerson(browser, { isFirstVisit: true });
  await page.goto("/");

  // Reporting is one tap away from the very first paint, onboarding or not.
  const report = page.getByRole("link", { name: "Report waste" });
  await expect(report).toBeVisible();
  await expect(report).toBeInViewport();

  const onboarding = page.getByRole("region", { name: "Welcome" });
  await expect(onboarding).toContainText("1 of 3");
  await onboarding.getByRole("button", { name: "Next" }).click();
  await expect(onboarding).toContainText("2 of 3");
  await expect(onboarding.getByRole("heading", { name: "The AI helps, you decide" })).toBeFocused();
  await onboarding.getByRole("button", { name: "Skip" }).click();
  await expect(onboarding).toHaveCount(0);

  // Skipped once means gone on the next visit, and it never shows on the report screen.
  await page.reload();
  await expect(page.getByRole("link", { name: "Report waste" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Welcome" })).toHaveCount(0);
  const fresh = await newPerson(browser, { isFirstVisit: true });
  await fresh.page.goto("/report");
  await expect(fresh.page.getByRole("region", { name: "Welcome" })).toHaveCount(0);
});

test("the landing page links to open data and staff sign-in", async ({ browser }) => {
  const { page } = await newPerson(browser);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Report desert waste in one minute. Protect the camels.");
  for (const name of ["Impact so far", "How it works", "Why it works", "Open data", "For the clean-up team"]) {
    await expect(page.getByRole("heading", { name, level: 2 })).toBeVisible();
  }
  const staff = page.getByRole("region", { name: "For the clean-up team" });
  await staff.getByRole("link", { name: "Staff sign-in" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("the landing page is right to left in Arabic", async ({ browser }) => {
  const context = await browser.newContext();
  await context.addInitScript(() => window.localStorage.setItem("dhafra.onboarding.done", "1"));
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("link", { name: "بلّغ عن نفايات" })).toBeInViewport();
});
