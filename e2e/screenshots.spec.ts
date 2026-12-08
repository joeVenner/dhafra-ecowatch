import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { test, type Browser, type Page } from "@playwright/test";
import { bearer, createStaff, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

/**
 * Proof screenshots of every page and panel in English and Arabic, at phone size.
 * Not part of the normal run: `SCREENSHOTS=1 npm run test:e2e -- screenshots`.
 * Seeds the local database with sample history first, so dashboards look like a running pilot.
 * Writes JPEGs to docs/screenshots/ (local test data only).
 */
test.skip(!process.env.SCREENSHOTS, "set SCREENSHOTS=1 to refresh docs/screenshots");
test.use({ viewport: { width: 390, height: 844 } });

const OUT = "docs/screenshots";

async function signedIn(browser: Browser, email: string, password: string): Promise<Page> {
  const { page } = await newPerson(browser);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => url.pathname !== "/login");
  return page;
}

/** Long lists are cut at this height: the top of a page is what a proof screenshot needs. */
const MAX_HEIGHT = 2600;

async function capture(page: Page, file: string): Promise<void> {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const width = page.viewportSize()?.width ?? 390;
  await page.screenshot({ path: file, type: "jpeg", quality: 65, fullPage: true, clip: { x: 0, y: 0, width, height: Math.min(height, MAX_HEIGHT) } });
}

async function shoot(page: Page, name: string, path: string): Promise<void> {
  // newPerson pins English at every load; the language button switches this view to Arabic.
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  await capture(page, `${OUT}/en-${name}.jpg`);
  await page.getByRole("button", { name: "العربية" }).first().click();
  await page.waitForTimeout(800);
  await capture(page, `${OUT}/ar-${name}.jpg`);
}

test("refresh proof screenshots", async ({ browser, request }) => {
  test.setTimeout(300_000);
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  execFileSync("node", ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "scripts/seed-demo.mjs"], {
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: process.env.E2E_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: process.env.E2E_SERVICE_ROLE_KEY },
    stdio: "ignore",
  });

  // Data: two reports, one assigned and one marked for review.
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);
  const spotId = await spotOfReporter(await userIdOf(reporter.page));
  const second = await newPerson(browser);
  await reportSpot(second.page);
  const admin = await createStaff("admin");
  const supervisor = await createStaff("supervisor");
  const worker = await createStaff("responder");
  await request.post(`/api/spots/${spotId}/assign`, { headers: bearer(supervisor.token), data: { assigneeId: worker.userId } });

  const visitor = await newPerson(browser, { isFirstVisit: true });
  await shoot(visitor.page, "home-first-visit", "/");
  await shoot(reporter.page, "home-returning", "/");
  await shoot(reporter.page, "me-save-account", "/me");
  await shoot(reporter.page, "map", "/map");
  await shoot(reporter.page, "insights", "/insights");
  await shoot(visitor.page, "login", "/login");
  await shoot(await signedIn(browser, worker.email, worker.password), "console-work", "/console/work");
  const supervisorPage = await signedIn(browser, supervisor.email, supervisor.password);
  for (const section of ["review", "assign", "team"]) {
    await shoot(supervisorPage, `console-${section}`, `/console/${section}`);
  }
  const adminPage = await signedIn(browser, admin.email, admin.password);
  for (const [name, path] of [["console-overview", "/console"], ["console-accounts", "/console/accounts"], ["console-activity", "/console/activity"], ["console-analytics", "/console/analytics"]]) {
    await shoot(adminPage, name, path);
  }
});
