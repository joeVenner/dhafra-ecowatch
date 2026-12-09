import { expect, test } from "@playwright/test";
import { accessToken, adminClient, bearer, createStaff, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

/**
 * Role foundation: every API route checks the role on the server, worker admins can do
 * everything a worker can plus override claims, and a disabled account is refused everywhere.
 */
test("roles are enforced on the server and disabled accounts are refused", async ({ browser, request }) => {
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);
  const reporterToken = await accessToken(reporter.page);
  const spotId = await spotOfReporter(await userIdOf(reporter.page));

  const worker = await createStaff("responder");
  const supervisor = await createStaff("supervisor");
  const claim = (token: string, action: "claim" | "release") =>
    request.post(`/api/spots/${spotId}/claim`, { headers: bearer(token), data: { action } });

  // /api/me reports the role from the database.
  expect(await (await request.get("/api/me", { headers: bearer(supervisor.token) })).json()).toMatchObject({ role: "supervisor" });

  // Users cannot see the worklist; workers and worker admins can.
  expect((await request.get("/api/responder/worklist", { headers: bearer(reporterToken) })).status()).toBe(403);
  expect((await request.get("/api/responder/worklist", { headers: bearer(worker.token) })).status()).toBe(200);
  expect((await request.get("/api/responder/worklist", { headers: bearer(supervisor.token) })).status()).toBe(200);

  // A worker claims; a worker admin may release someone else's claim, a user may not.
  expect((await claim(worker.token, "claim")).status()).toBe(200);
  expect((await claim(reporterToken, "release")).status()).toBe(403);
  expect((await claim(supervisor.token, "release")).status()).toBe(200);

  // A disabled account keeps its token but every call is refused.
  const { error } = await adminClient().from("profiles").update({ is_disabled: true }).eq("id", worker.userId);
  expect(error).toBeNull();
  for (const path of ["/api/me", "/api/responder/worklist", "/api/me/reports", `/api/work/spots/${spotId}`]) {
    const response = await request.get(path, { headers: bearer(worker.token) });
    expect(response.status(), path).toBe(403);
    expect(await response.json()).toMatchObject({ error: "forbidden", detail: "account_disabled" });
  }
  expect((await claim(worker.token, "claim")).status()).toBe(403);
  const mission = await request.post("/api/work/mission", { headers: bearer(worker.token), data: {} });
  expect(mission.status()).toBe(403);
});
