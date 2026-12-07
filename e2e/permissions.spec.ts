import { expect, test, type Page } from "@playwright/test";
import { accessToken, adminClient, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

/**
 * Who may do what, checked through the real API against the local database:
 * role gates, claim races, ownership of claims and clean-ups, and public privacy.
 */

/** Passes the JPEG magic-byte check; the content does not matter for permission tests. */
function fakeJpeg(): Buffer {
  const bytes = Buffer.alloc(4096);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes;
}

async function signInResponder(page: Page): Promise<string> {
  await page.goto("/responder");
  await page.getByLabel("Invite code").fill(process.env.E2E_RESPONDER_CODE ?? "");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Spots to clean" })).toBeVisible();
  return accessToken(page);
}

test("roles, claim races and ownership are enforced", async ({ browser, request }) => {
  const db = adminClient();
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);
  const reporterToken = await accessToken(reporter.page);
  const spotId = await spotOfReporter(await userIdOf(reporter.page));

  const first = await newPerson(browser);
  const second = await newPerson(browser);
  const firstToken = await signInResponder(first.page);
  const secondToken = await signInResponder(second.page);
  const claim = (token: string, action: "claim" | "release") =>
    request.post(`/api/spots/${spotId}/claim`, { headers: { Authorization: `Bearer ${token}` }, data: { action } });

  // Reporters cannot claim; unauthenticated callers cannot either.
  expect((await claim(reporterToken, "claim")).status()).toBe(403);
  expect((await request.post(`/api/spots/${spotId}/claim`, { data: { action: "claim" } })).status()).toBe(401);

  // Two responders claim at the same moment: exactly one wins.
  const [a, b] = await Promise.all([claim(firstToken, "claim"), claim(secondToken, "claim")]);
  expect([a.status(), b.status()].sort()).toEqual([200, 409]);
  const winnerToken = a.status() === 200 ? firstToken : secondToken;
  const loserToken = a.status() === 200 ? secondToken : firstToken;

  // The loser cannot release or submit an after photo for someone else's claim.
  expect((await claim(loserToken, "release")).status()).toBe(403);
  const after = await request.post(`/api/spots/${spotId}/cleanups`, {
    headers: { Authorization: `Bearer ${loserToken}` },
    multipart: { lat: "23.0412", lng: "53.7957", accuracy_m: "8", captured_at: new Date().toISOString(), image: { name: "a.jpg", mimeType: "image/jpeg", buffer: fakeJpeg() } },
  });
  expect(after.status()).toBe(404);

  // The winner can release, and the audit trail records claim and release.
  expect((await claim(winnerToken, "release")).status()).toBe(200);
  const { data: audit } = await db.from("audit_events").select("note").eq("spot_id", spotId).order("id");
  expect(audit?.map((event) => event.note)).toEqual(["spot created from report", "claim", "release"]);

  // Deciding someone else's (or a made-up) clean-up looks the same as a missing one.
  const decide = await request.post(`/api/cleanups/${crypto.randomUUID()}/decision`, {
    headers: { Authorization: `Bearer ${winnerToken}` },
    data: { decision: "confirmed" },
  });
  expect(decide.status()).toBe(404);

  // Exact coordinates never reach the public endpoint: every value has at most 3 decimals.
  const publicBody = (await (await request.get("/api/spots/public")).json()) as { spots: { lat: number; lng: number }[] };
  expect(publicBody.spots.length).toBeGreaterThan(0);
  for (const publicSpot of publicBody.spots) {
    for (const value of [publicSpot.lat, publicSpot.lng]) {
      expect(Number(value.toFixed(3))).toBe(value);
    }
  }

  for (const person of [reporter, first, second]) {
    await person.context.close();
  }
});
