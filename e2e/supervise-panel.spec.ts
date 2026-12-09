import { expect, test, type Page } from "@playwright/test";
import { adminClient, bearer, createStaff, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("a worker admin assigns a spot and reviews doubtful items", async ({ browser, request }) => {
  const supervisor = await createStaff("supervisor");
  const worker = await createStaff("responder");
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);
  const spotId = await spotOfReporter(await userIdOf(reporter.page));

  const { page } = await newPerson(browser);
  await signIn(page, supervisor.email, supervisor.password);
  await expect(page).toHaveURL(/\/console$/);
  // The overview counts what waits; its card opens the assign page.
  await page.getByRole("link", { name: /spots without a worker/ }).click();
  await expect(page).toHaveURL(/\/console\/assign$/);
  await expect(page.getByRole("heading", { name: "Spots to assign" })).toBeVisible();

  // The team's load comes first: every worker with what they are doing now.
  const board = page.getByRole("region", { name: "Team right now" });
  await expect(board.getByRole("row").filter({ hasText: worker.email })).toContainText("Free");

  // The AI suggests a worker (demo mode: the least busy one); "Use this worker" only fills the picker.
  const row = page.locator(`[data-spot-id="${spotId}"]`).filter({ has: page.getByLabel("Assign to") });
  await row.getByRole("button", { name: "Suggest a worker" }).click();
  await expect(row.getByRole("status").filter({ hasText: "AI suggests" })).toBeVisible();
  await row.getByRole("button", { name: "Use this worker" }).click();
  await expect(row.getByLabel("Assign to")).not.toHaveValue("");

  // Assign the new spot to the worker; the picker says who is free.
  await expect(row.getByLabel("Assign to").locator("option", { hasText: `${worker.email} · free` })).toHaveCount(1);
  await row.getByLabel("Assign to").selectOption(worker.userId);
  await row.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("main").getByRole("status").first()).toHaveText("Assignment saved.");
  await page.getByRole("navigation", { name: "Console menu" }).getByRole("link", { name: "Team" }).click();
  const team = page.getByRole("region", { name: "Workers" });
  await expect(team.getByRole("listitem").filter({ hasText: worker.email })).toContainText("Assigned: 1");
  const db = adminClient();
  expect((await db.from("spots").select("assigned_to").eq("id", spotId).single()).data?.assigned_to).toBe(worker.userId);

  // The AI was unsure: the spot shows in the review queue; hiding takes two taps.
  await db.from("spots").update({ needs_review: true }).eq("id", spotId);
  await page.goto("/console/review");
  const card = page.getByRole("region", { name: "To review" }).locator(`[data-spot-id="${spotId}"]`);
  await expect(card).toContainText("The AI was unsure");
  await card.getByRole("button", { name: "Hide" }).click();
  await card.getByRole("button", { name: "Tap again to hide" }).click();
  const hidden = page.getByRole("region", { name: "To review" }).locator(`[data-spot-id="${spotId}"]`);
  await expect(hidden).toContainText("Hidden from the public");
  const flagged = (await db.from("spots").select("status, assigned_to, needs_review").eq("id", spotId).single()).data;
  expect(flagged).toMatchObject({ status: "flagged", assigned_to: null, needs_review: false });

  // Show it again: back to open and out of the queue.
  await hidden.getByRole("button", { name: "Show again" }).click();
  await expect(page.getByRole("region", { name: "To review" }).locator(`[data-spot-id="${spotId}"]`)).toHaveCount(0);
  expect((await db.from("spots").select("status").eq("id", spotId).single()).data?.status).toBe("open");

  // Every step is audited.
  const { data: audit } = await db.from("audit_events").select("from_status, to_status, note").eq("spot_id", spotId).order("id");
  expect(audit).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ from_status: "assign:none", to_status: `assign:${worker.userId}` }),
      expect.objectContaining({ from_status: "open", to_status: "flagged", note: expect.stringMatching(/^review:flag;/) }),
      expect.objectContaining({ from_status: "flagged", to_status: "open", note: expect.stringMatching(/^review:unflag;/) }),
    ]),
  );

  // Approving needs a needs_review spot.
  const approve = await request.post(`/api/spots/${spotId}/review`, { headers: bearer(supervisor.token), data: { action: "approve" } });
  expect(approve.status()).toBe(409);
});

test("only worker admins and admins can assign or review", async ({ browser, request }) => {
  const worker = await createStaff("responder");
  const supervisor = await createStaff("supervisor");
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);
  const spotId = await spotOfReporter(await userIdOf(reporter.page));

  expect((await request.get("/api/supervise", { headers: bearer(worker.token) })).status()).toBe(403);
  expect((await request.get("/api/supervise")).status()).toBe(401);
  expect((await request.post(`/api/spots/${spotId}/assign`, { headers: bearer(worker.token), data: { assigneeId: worker.userId } })).status()).toBe(403);
  expect((await request.post(`/api/spots/${spotId}/review`, { headers: bearer(worker.token), data: { action: "flag" } })).status()).toBe(403);
  expect((await request.post("/api/supervise/assign-suggestion", { headers: bearer(worker.token), data: { spotId } })).status()).toBe(403);
  expect((await request.post("/api/supervise/assign-suggestion", { headers: bearer(supervisor.token), data: { spotId: "not-a-uuid" } })).status()).toBe(400);
  // Only workers are offered: worker admins and admins do not clean.
  const team = (await (await request.get("/api/supervise", { headers: bearer(supervisor.token) })).json()) as { team: { role: string }[] };
  expect(team.team.every((member) => member.role === "responder")).toBe(true);

  // A reporter cannot be assigned work; unknown actions are refused.
  const reporterId = await userIdOf(reporter.page);
  const badAssignee = await request.post(`/api/spots/${spotId}/assign`, { headers: bearer(supervisor.token), data: { assigneeId: reporterId } });
  expect(badAssignee.status()).toBe(400);
  expect(await badAssignee.json()).toMatchObject({ detail: "invalid_assignee" });
  expect((await request.post(`/api/spots/${spotId}/review`, { headers: bearer(supervisor.token), data: { action: "delete" } })).status()).toBe(400);

  // Reopen only works on a cleaned spot marked for review, and marks it so no points are paid twice.
  const db = adminClient();
  await db.from("spots").update({ status: "cleaned", needs_review: false, cleaned_at: new Date().toISOString(), kg_removed: 3 }).eq("id", spotId);
  const early = await request.post(`/api/spots/${spotId}/review`, { headers: bearer(supervisor.token), data: { action: "reopen" } });
  expect(early.status()).toBe(409);
  await db.from("spots").update({ needs_review: true }).eq("id", spotId);
  expect((await request.post(`/api/spots/${spotId}/review`, { headers: bearer(supervisor.token), data: { action: "reopen" } })).status()).toBe(200);
  const reopened = (await db.from("spots").select("status, reopened_at, kg_removed, cleaned_at").eq("id", spotId).single()).data;
  expect(reopened).toMatchObject({ status: "open", kg_removed: null, cleaned_at: null });
  expect(reopened?.reopened_at).not.toBeNull();

  // A disabled worker admin is refused even with a live token.
  await adminClient().from("profiles").update({ is_disabled: true }).eq("id", supervisor.userId);
  expect((await request.get("/api/supervise", { headers: bearer(supervisor.token) })).status()).toBe(403);
});
