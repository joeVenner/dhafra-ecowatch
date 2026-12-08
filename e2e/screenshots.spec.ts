import { mkdirSync } from "node:fs";
import { test, type Browser, type Page } from "@playwright/test";
import { bearer, createStaff, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

/**
 * Proof screenshots of every page and panel in English and Arabic, at phone size.
 * Not part of the normal run: `SCREENSHOTS=1 npm run test:e2e -- screenshots`.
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

async function shoot(page: Page, name: string, path: string): Promise<void> {
  // newPerson pins English at every load; the language button switches this view to Arabic.
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/en-${name}.jpg`, type: "jpeg", quality: 70, fullPage: true });
  await page.getByRole("button", { name: "العربية" }).first().click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/ar-${name}.jpg`, type: "jpeg", quality: 70, fullPage: true });
}

test("refresh proof screenshots", async ({ browser, request }) => {
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });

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
  await shoot(await signedIn(browser, worker.email, worker.password), "work", "/work");
  await shoot(await signedIn(browser, supervisor.email, supervisor.password), "supervise", "/supervise");
  await shoot(await signedIn(browser, admin.email, admin.password), "admin", "/admin");
});
