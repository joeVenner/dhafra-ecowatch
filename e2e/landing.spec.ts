import { expect, test, type Page } from "@playwright/test";
import { newPerson } from "./helpers";

// The smallest common phone the requirement names.
test.use({ viewport: { width: 390, height: 664 } });

/** The header's account menu renders only after hydration, so absence checks after it are meaningful. */
async function waitForHydration(page: Page, staffLinkName: string): Promise<void> {
  await expect(page.locator("header").getByRole("link", { name: staffLinkName })).toBeVisible();
}

test("a first visit shows skippable onboarding without blocking the report button", async ({ browser }) => {
  const { context, page } = await newPerson(browser, { isFirstVisit: true });
  await page.goto("/");

  // Reporting is one tap away from the very first paint, onboarding or not.
  const report = page.getByRole("link", { name: "Report waste" });
  await expect(report).toBeInViewport();

  const onboarding = page.getByRole("region", { name: "Welcome" });
  await expect(onboarding).toContainText("1 of 3");
  await onboarding.getByRole("button", { name: "Next" }).click();
  await expect(onboarding).toContainText("2 of 3");
  await expect(onboarding.getByRole("heading", { name: "The AI helps, you decide" })).toBeFocused();
  await onboarding.getByRole("button", { name: "Skip" }).click();
  await expect(onboarding).toHaveCount(0);
  // Focus does not fall to the page body when the cards close.
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();

  // Skipped once means gone on the next visit.
  await page.reload();
  await waitForHydration(page, "Staff sign-in");
  await expect(report).toBeInViewport();
  await expect(page.getByRole("region", { name: "Welcome" })).toHaveCount(0);
  await context.close();
});

test("the landing page links to open data and staff sign-in", async ({ browser }) => {
  const { context, page } = await newPerson(browser);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Report desert waste in one minute. Protect the camels.");
  for (const name of ["Impact so far", "How it works", "Why it works", "Open data", "For the clean-up team"]) {
    await expect(page.getByRole("heading", { name, level: 2 })).toBeVisible();
  }
  const staff = page.getByRole("region", { name: "For the clean-up team" });
  await staff.getByRole("link", { name: "Staff sign-in" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await context.close();
});

test("the facts about camels name and link their sources", async ({ browser }) => {
  const { context, page } = await newPerson(browser);
  await page.goto("/");
  const facts = page.getByRole("region", { name: "Plastic left in the desert kills camels" });
  await expect(facts).toContainText("About 1%");
  const sources = facts.getByRole("link");
  await expect(sources).toHaveCount(5);
  for (const link of await sources.all()) {
    await expect(link).toHaveAttribute("href", /^https:\/\//);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  }
  await context.close();
});

test("in Arabic the page is right to left and Report waste is still in the first screen, even with onboarding", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await waitForHydration(page, "دخول الفريق");
  await expect(page.getByRole("region", { name: "أهلاً بك" })).toBeVisible();
  await expect(page.getByRole("link", { name: "بلّغ عن نفايات" })).toBeInViewport();
  await context.close();
});

test("on a phone the tab bar reaches every public page and marks the current one", async ({ browser }) => {
  const { context, page } = await newPerson(browser);
  await page.goto("/");
  const tabs = page.getByRole("navigation", { name: "Main" });
  await expect(tabs.getByRole("link")).toHaveCount(5);
  await expect(tabs.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");

  await tabs.getByRole("link", { name: "Map" }).click();
  await expect(page).toHaveURL(/\/map$/);
  await expect(tabs.getByRole("link", { name: "Map" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Insights" }).click();
  await expect(page).toHaveURL(/\/insights$/);
  await tabs.getByRole("link", { name: "My account" }).click();
  await expect(page).toHaveURL(/\/me$/);

  // The camera flow keeps the whole screen: no tab bar there.
  await tabs.getByRole("link", { name: "Report" }).click();
  await expect(page).toHaveURL(/\/report$/);
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await context.close();
});
