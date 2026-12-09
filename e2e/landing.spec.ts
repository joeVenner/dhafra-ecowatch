import { expect, test, type Locator, type Page } from "@playwright/test";
import { newPerson } from "./helpers";

// The smallest common phone the requirement names.
test.use({ viewport: { width: 390, height: 664 } });

/** Fully visible above the phone tab bar, not merely touching the viewport. */
async function expectAboveTabBar(page: Page, target: Locator, tabBarName: string): Promise<void> {
  await expect(target).toBeVisible();
  const [box, bar] = await Promise.all([target.boundingBox(), page.getByRole("navigation", { name: tabBarName }).boundingBox()]);
  expect(box).not.toBeNull();
  expect(bar).not.toBeNull();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(bar?.y ?? 0);
}

/** The header's account menu renders only after hydration, so absence checks after it are meaningful. */
async function waitForHydration(page: Page, staffLinkName: string): Promise<void> {
  await expect(page.locator("header").getByRole("link", { name: staffLinkName })).toBeVisible();
}

test("a first visit shows skippable onboarding without blocking the report button", async ({ browser }) => {
  const { context, page } = await newPerson(browser, { isFirstVisit: true });
  await page.goto("/");

  // Reporting is one tap away from the very first paint, onboarding or not.
  const report = page.getByRole("link", { name: "Report waste" });
  await expectAboveTabBar(page, report, "Main");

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
  await expectAboveTabBar(page, report, "Main");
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
  await expect(facts).toContainText("Up to 64 kg");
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
  await expectAboveTabBar(page, page.getByRole("link", { name: "بلّغ عن نفايات" }), "الرئيسية");
  // The facts read in Arabic too, with the same figures.
  await expect(page.getByRole("region", { name: "البلاستيك المتروك في الصحراء يقتل الإبل" })).toContainText("نحو 1%");
  await context.close();
});

test("the full-width landing never scrolls sideways, in either language, on a phone or a laptop", async ({ browser }) => {
  for (const viewport of [{ width: 390, height: 664 }, { width: 1280, height: 800 }]) {
    for (const language of ["en", "ar"] as const) {
      const context = await browser.newContext({ viewport });
      await context.addInitScript((value) => window.localStorage.setItem("dhafra.language", value), language);
      const page = await context.newPage();
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("lang", language);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${language} at ${viewport.width}px`).toBeLessThanOrEqual(0);
      await context.close();
    }
  }
});

test("the looping art can be paused, and stays still for people who ask for less motion", async ({ browser }) => {
  const { context, page } = await newPerson(browser);
  await page.goto("/");
  const pause = page.getByRole("button", { name: "Pause animation" });
  const caravanRunning = () =>
    page.locator(".caravan-row").evaluate((row) => row.getAnimations().some((animation) => animation.playState === "running"));
  await expect.poll(caravanRunning).toBe(true);
  const scanRunning = () =>
    page.locator(".ai-scan").evaluate((photo) => photo.getAnimations({ subtree: true }).some((animation) => animation.playState === "running"));
  await expect.poll(scanRunning).toBe(true);
  await pause.click();
  await expect(pause).toHaveAttribute("aria-pressed", "true");
  await expect.poll(caravanRunning).toBe(false);
  await expect.poll(scanRunning).toBe(false);
  // Remembered on this browser.
  await page.reload();
  await expect(page.getByRole("button", { name: "Pause animation" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(caravanRunning).toBe(false);
  await context.close();

  const still = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 390, height: 664 } });
  const stillPage = await still.newPage();
  await stillPage.goto("/");
  await expect(stillPage.locator(".caravan-row")).toBeAttached();
  const animations = await stillPage.locator(".caravan-row").evaluate((row) => row.getAnimations({ subtree: true }).length);
  expect(animations).toBe(0);
  const aiAnimations = await stillPage.locator(".ai-scan").evaluate((photo) => photo.getAnimations({ subtree: true }).length);
  expect(aiAnimations).toBe(0);
  await expect(stillPage.getByRole("button", { name: "إيقاف الحركة" })).toBeHidden();
  await still.close();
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
