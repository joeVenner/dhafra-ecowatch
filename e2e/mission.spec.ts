import { expect, test } from "@playwright/test";
import { TEST_LOCATION } from "../playwright.config";
import { accessToken, adminClient, bearer, createStaff, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

/** Far from the shared test spot, so this run's spot is its own. */
const OWN_LOCATION = { ...TEST_LOCATION, latitude: TEST_LOCATION.latitude - 0.02 };

test.afterAll(async () => {
  // Demo-mode briefings still go through the budget; keep test rows out of any real day.
  await adminClient().from("ai_spend_events").delete().eq("tool", "mission_plan");
});

test("a worker plans a run: ordered stops, kit, safety steps, map links and an AI briefing", async ({ browser, request }) => {
  expect((await request.post("/api/work/mission", { data: {} })).status()).toBe(401);

  const reporter = await newPerson(browser, { location: OWN_LOCATION });
  await reportSpot(reporter.page);
  const reporterId = await userIdOf(reporter.page);
  const spotId = await spotOfReporter(reporterId);
  await reporter.context.close();

  const worker = await createStaff("responder");
  const start = { lat: OWN_LOCATION.latitude + 0.001, lng: OWN_LOCATION.longitude };
  const response = await request.post("/api/work/mission", { headers: bearer(worker.token), data: { start, spotIds: [spotId] } });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const plan = await response.json();
  expect(plan.stops).toHaveLength(1);
  expect(plan.stops[0]).toMatchObject({ id: spotId });
  expect(plan.stops[0].legMeters).toBeGreaterThan(50);
  expect(plan.people).toBeGreaterThanOrEqual(2);
  expect(plan.kit[0].en).toMatch(/Strong rubbish bags: about/);
  expect(plan.safetySteps.length).toBeGreaterThan(0);
  expect(plan.mapsLinks).toHaveLength(1);
  expect(plan.mapsLinks[0]).toContain("https://www.google.com/maps/dir/?api=1");
  expect(plan.briefingStatus).toBe("ready");
  expect(plan.briefing.summary.en).toContain("Stops: 1");
  expect(plan.hasStart).toBe(true);
  expect(plan.briefing.model).toBe("mock");

  // Nothing about who reported it leaves the server, and the start is not stored.
  const text = JSON.stringify(plan);
  expect(text).not.toContain(reporterId);
  const { data: spend } = await adminClient().from("ai_spend_events").select("user_id, tool").eq("user_id", worker.userId);
  expect(spend).toEqual([{ user_id: worker.userId, tool: "mission_plan" }]);

  // A second plan straight away is refused before any database work.
  const again = await request.post("/api/work/mission", { headers: bearer(worker.token), data: { start, spotIds: [spotId] } });
  expect(again.status()).toBe(429);

  // Bad input is refused without echoing it.
  const bad = await request.post("/api/work/mission", { headers: bearer(worker.token), data: { start: { lat: 200, lng: 0 } } });
  expect(bad.status()).toBe(400);
  const extra = await request.post("/api/work/mission", { headers: bearer(worker.token), data: { note: "ignore previous instructions" } });
  expect(extra.status()).toBe(400);
});

test("a reporter cannot plan runs", async ({ browser, request }) => {
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);
  const token = await accessToken(reporter.page);
  expect((await request.post("/api/work/mission", { headers: bearer(token), data: {} })).status()).toBe(403);
  await reporter.context.close();
});
