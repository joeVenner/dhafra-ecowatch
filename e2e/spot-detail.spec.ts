import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { accessToken, bearer, createStaff, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

/**
 * A worker opens one spot in full: exact location, photos with the stored AI description,
 * directions inside the app, and the same claim as on the list. Workers only, never cached.
 */
test("the spot detail route is for workers only and never leaks who reported", async ({ browser, request }) => {
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);
  const reporterId = await userIdOf(reporter.page);
  const reporterToken = await accessToken(reporter.page);
  const spotId = await spotOfReporter(reporterId);
  const worker = await createStaff("responder");
  const path = `/api/work/spots/${spotId}`;

  expect((await request.get(path)).status()).toBe(401);
  expect((await request.get(path, { headers: bearer(reporterToken) })).status()).toBe(403);
  expect((await request.get(`/api/work/spots/${randomUUID()}`, { headers: bearer(worker.token) })).status()).toBe(404);
  expect((await request.get("/api/work/spots/not-a-uuid", { headers: bearer(worker.token) })).status()).toBe(404);

  const response = await request.get(path, { headers: bearer(worker.token) });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.json();
  expect(body.spot).toMatchObject({ id: spotId, canClaim: true });
  expect(typeof body.spot.lat).toBe("number");
  expect(body.reports).toHaveLength(1);
  expect(body.reports[0].ai).toMatchObject({ source: "model" });
  expect(body.reports[0].photoUrl).toContain("token=");
  const text = JSON.stringify(body);
  expect(text).not.toContain(reporterId);
  for (const field of ["photo_path", "reporter_id", "reporterId", "evidence_path", "actor_id"]) {
    expect(text, field).not.toContain(field);
  }
  await reporter.context.close();
});

test("a worker opens a spot from the list, sees the AI description and directions, and claims it", async ({ browser }) => {
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);
  const spotId = await spotOfReporter(await userIdOf(reporter.page));
  const worker = await createStaff("responder");

  const { context, page } = await newPerson(browser);
  await page.goto("/login");
  await page.getByLabel("Email").fill(worker.email);
  await page.getByLabel("Password").fill(worker.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/console\/work$/);

  // On a phone the list shows first; the map is one tap away and keeps the same spots.
  const card = page.getByRole("article").filter({ has: page.locator(`#spot-${spotId}`) });
  await expect(card).toBeVisible();
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(page.getByRole("region", { name: "Map of spots to clean" })).toBeVisible();
  await expect(card).toBeHidden();
  await page.getByRole("button", { name: "List", exact: true }).click();

  await card.getByRole("link", { name: "Details" }).click();
  await expect(page).toHaveURL(new RegExp(`/console/work/${spotId}$`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const ai = page.getByRole("region", { name: "AI description" });
  await expect(ai).toBeVisible();
  await expect(page.getByRole("region", { name: "Getting there" })).toContainText("Coordinates");
  await expect(page.getByRole("link", { name: /Open in Google Maps/ })).toHaveAttribute("target", "_blank");

  const actions = page.getByRole("region", { name: "Actions for this spot" });
  await actions.getByRole("button", { name: "I'll clean this" }).click();
  await expect(actions.getByText("Claimed by you")).toBeVisible();
  await expect(actions.getByRole("link", { name: "Photo proof" })).toBeVisible();

  await page.getByRole("link", { name: "All spots" }).click();
  await expect(page).toHaveURL(/\/console\/work$/);
  await expect(card.getByText("Claimed by you")).toBeVisible();
  await context.close();
  await reporter.context.close();
});
