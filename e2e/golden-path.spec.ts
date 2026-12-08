import { expect, test } from "@playwright/test";
import { TEST_LOCATION } from "../playwright.config";
import { accessToken, adminClient, newPerson, spotOfReporter, userIdOf } from "./helpers";

/**
 * Golden path (spec section 12): report → confirm → on the map → responder claims →
 * after photo → AI "partial" → spot reopens → claim again → AI "cleaned" → human confirms
 * → spot cleaned, points awarded, every step audited. Runs with the demo AI, whose
 * before/after answer is "partial" on the first call per waste-type set and "cleaned" after,
 * per dev-server process; the runner starts a fresh server and database each time.
 */
test("report to verified clean-up", async ({ browser, request }) => {
  const db = adminClient();

  // --- Reporter --------------------------------------------------------------------
  const reporter = await newPerson(browser);
  await reporter.page.goto("/report");
  const captureButton = reporter.page.getByRole("button", { name: "Take photo" });
  await expect(captureButton).toBeEnabled({ timeout: 60_000 });
  await captureButton.click();

  await expect(reporter.page.getByRole("heading", { name: /Plastic bags at a camp/ })).toBeVisible({ timeout: 60_000 });
  await expect(reporter.page.getByText("Demo mode: AI answers are fixed examples")).toBeVisible();
  await reporter.page.getByRole("button", { name: "Correct" }).click();
  await expect(reporter.page.getByRole("heading", { name: "Thank you!" })).toBeVisible();
  await expect(reporter.page.getByText("A new waste spot was added to the map.")).toBeVisible();
  await expect(reporter.page.getByText("+10", { exact: false })).toBeVisible();

  const reporterId = await userIdOf(reporter.page);
  const spotId = await spotOfReporter(reporterId);
  expect((await db.from("spots").select("status").eq("id", spotId).single()).data?.status).toBe("open");

  // A reporter cannot see the responder worklist.
  const reporterToken = await accessToken(reporter.page);
  const forbidden = await request.get("/api/responder/worklist", { headers: { Authorization: `Bearer ${reporterToken}` } });
  expect(forbidden.status()).toBe(403);

  // --- Public map shows it, rounded -----------------------------------------------------
  const publicResponse = await request.get("/api/spots/public");
  const publicBody = (await publicResponse.json()) as { spots: Record<string, unknown>[] };
  const rounded = { lat: Math.round(TEST_LOCATION.latitude * 1000) / 1000, lng: Math.round(TEST_LOCATION.longitude * 1000) / 1000 };
  const mine = publicBody.spots.find((item) => item.lat === rounded.lat && item.lng === rounded.lng);
  expect(mine).toBeDefined();
  // Only public fields: no ids, people, photos or claim data.
  expect(mine?.firstReportedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/); // dates only, never times
  expect(Object.keys(mine ?? {}).sort()).toEqual(
    ["amount", "animalRisk", "bagsFilled", "cleanedAt", "firstReportedAt", "isSample", "kgRemoved", "lat", "lng", "priorityLevel", "reportCount", "status", "wasteTypes"].sort(),
  );

  // --- Responder signs in and claims ----------------------------------------------------
  const responder = await newPerson(browser);
  await responder.page.goto("/responder");
  await responder.page.getByLabel("Invite code").fill("wrong-code-000000");
  await responder.page.getByRole("button", { name: "Sign in" }).click();
  await expect(responder.page.getByText("That code is not right. Check it and try again.")).toBeVisible();
  await responder.page.getByLabel("Invite code").fill(process.env.E2E_RESPONDER_CODE ?? "");
  await responder.page.getByRole("button", { name: "Sign in" }).click();
  await expect(responder.page.getByRole("heading", { name: "Spots to clean" })).toBeVisible();
  const responderId = await userIdOf(responder.page);
  const card = () => responder.page.getByRole("article").filter({ has: responder.page.locator(`#spot-${spotId}`) });

  await card().getByRole("button", { name: "I'll clean this" }).click();
  await expect(card().getByText("Claimed by you")).toBeVisible();

  // --- First after photo: demo AI says "partial" → confirming reopens the spot -----------
  await card().getByRole("link", { name: "Photo proof" }).click();
  const afterCapture = responder.page.getByRole("button", { name: "Take photo" });
  await expect(afterCapture).toBeEnabled({ timeout: 60_000 });
  await responder.page.getByLabel("Bags filled (optional)").fill("2");
  await afterCapture.click();
  await expect(responder.page.getByRole("heading", { name: /Partly cleaned/ })).toBeVisible({ timeout: 60_000 });
  await responder.page.getByRole("button", { name: "Confirm (the spot stays open)" }).click();
  await expect(responder.page.getByRole("heading", { name: "The spot is open again for another clean-up." })).toBeVisible();
  expect((await db.from("spots").select("status").eq("id", spotId).single()).data?.status).toBe("open");

  // --- Second attempt: "cleaned" → confirm closes the spot ---------------------------------
  await responder.page.getByRole("link", { name: "Back to the worklist" }).click();
  await card().getByRole("button", { name: "I'll clean this" }).click();
  await card().getByRole("link", { name: "Photo proof" }).click();
  await expect(afterCapture).toBeEnabled({ timeout: 60_000 });
  await afterCapture.click();
  await expect(responder.page.getByRole("heading", { name: /Looks clean/ })).toBeVisible({ timeout: 60_000 });
  await responder.page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(responder.page.getByRole("heading", { name: "Spot closed as cleaned. Thank you!" })).toBeVisible();
  await expect(responder.page.getByText("+20", { exact: false })).toBeVisible();

  // --- Database: final state, points and a complete audit trail --------------------------
  const { data: finalSpot } = await db.from("spots").select("status, cleaned_at, claimed_by").eq("id", spotId).single();
  expect(finalSpot).toMatchObject({ status: "cleaned", claimed_by: null });
  expect(finalSpot?.cleaned_at).not.toBeNull();

  // Reporter: 10 for the report + 50 when their spot was cleaned. Responder: 20.
  const pointsOf = async (id: string) => (await db.from("profiles").select("role, points").eq("id", id).single()).data;
  expect(await pointsOf(reporterId)).toEqual({ role: "reporter", points: 60 });
  expect(await pointsOf(responderId)).toEqual({ role: "responder", points: 20 });

  const { data: audit } = await db.from("audit_events").select("from_status, to_status").eq("spot_id", spotId).order("id");
  expect(audit?.map((event) => `${event.from_status}->${event.to_status}`)).toEqual([
    "null->open",
    "open->claimed",
    "claimed->pending_review",
    "pending_review->open",
    "open->claimed",
    "claimed->pending_review",
    "pending_review->cleaned",
  ]);

  await reporter.context.close();
  await responder.context.close();
});
