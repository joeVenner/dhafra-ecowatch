import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { accessToken, adminClient, bearer, createStaff, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

/**
 * A worker opens one spot in full: exact location, photos with the stored AI description,
 * directions inside the app, and the same claim as on the list. Workers only, never cached.
 */
/** Every key in a JSON value, at any depth. */
function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(keysOf);
  }
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => [key, ...keysOf(child)]);
  }
  return [];
}

test("the spot detail route is for workers only and never leaks who reported or who was assigned", async ({ browser, request }) => {
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);
  const reporterId = await userIdOf(reporter.page);
  const reporterToken = await accessToken(reporter.page);
  const spotId = await spotOfReporter(reporterId);
  const worker = await createStaff("responder");
  const supervisor = await createStaff("supervisor");
  const path = `/api/work/spots/${spotId}`;
  // An assignment writes the assignee's id into the audit trail; it must not reach the history.
  expect((await request.post(`/api/spots/${spotId}/assign`, { headers: bearer(supervisor.token), data: { assigneeId: worker.userId } })).status()).toBe(200);

  const noToken = await request.get(path);
  expect(noToken.status()).toBe(401);
  expect(noToken.headers()["cache-control"]).toContain("no-store");
  expect((await request.get(path, { headers: bearer(reporterToken) })).status()).toBe(403);
  const unknown = await request.get(`/api/work/spots/${randomUUID()}`, { headers: bearer(worker.token) });
  expect(unknown.status()).toBe(404);
  expect(unknown.headers()["cache-control"]).toContain("no-store");
  expect((await request.get("/api/work/spots/not-a-uuid", { headers: bearer(worker.token) })).status()).toBe(404);

  const response = await request.get(path, { headers: bearer(worker.token) });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  const body = await response.json();
  expect(body.spot).toMatchObject({ id: spotId, canClaim: true, isAssignedToMe: true });
  expect(typeof body.spot.lat).toBe("number");
  // Other tests report at the same place, so their reports may share this spot.
  expect(body.reports.length).toBeGreaterThanOrEqual(1);
  for (const report of body.reports) {
    expect(report.ai).toMatchObject({ source: "model" });
    expect(report.photoUrl).toContain("token=");
  }
  const text = JSON.stringify(body);
  for (const userId of [reporterId, worker.userId, supervisor.userId]) {
    expect(text).not.toContain(userId);
  }
  expect(text).not.toContain("assign:");
  const leakyKeys = keysOf(body).filter((key) => key !== "id" && /(_id|Id$|path|Path|actor|reporter|assigned_to|claimed_by)/.test(key));
  expect(leakyKeys).toEqual([]);

  // A closed spot is not a responder's business (same 404 as an unknown id); reviewers still see it.
  const { error } = await adminClient().from("spots").update({ status: "cleaned" }).eq("id", spotId);
  expect(error).toBeNull();
  const closedForWorker = await request.get(path, { headers: bearer(worker.token) });
  expect(closedForWorker.status()).toBe(404);
  expect(await closedForWorker.json()).toEqual(await unknown.json());
  expect((await request.get(path, { headers: bearer(supervisor.token) })).status()).toBe(200);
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
  // Markers work from the keyboard: focus one and press Enter to select its spot.
  const marker = page.locator(".leaflet-marker-icon").first();
  await marker.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(page.locator("article[data-selected]")).toHaveCount(1);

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
