import { expect, test } from "@playwright/test";
import { accessToken, adminClient, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

/** US-3: optional voice note, transcribed and translated (demo AI), shown to responders. */
test("a voice note is transcribed, attached once, and shown to responders", async ({ browser, request }) => {
  const reporter = await newPerson(browser);
  await reporter.page.goto("/report");
  const capture = reporter.page.getByRole("button", { name: "Take photo" });
  await expect(capture).toBeEnabled({ timeout: 60_000 });
  await capture.click();

  const voice = reporter.page.getByRole("region", { name: "Voice note (optional)" });
  await expect(voice).toBeVisible({ timeout: 60_000 });
  await voice.getByRole("button", { name: "Record" }).click();
  await expect(voice.getByText(/Recording… \d+ s of 60/)).toBeVisible();
  await reporter.page.waitForTimeout(2500);
  await voice.getByRole("button", { name: "Stop" }).click();
  await voice.getByRole("button", { name: "Add voice note" }).click();
  const added = reporter.page.getByRole("region", { name: "Voice note added" });
  await expect(added).toContainText("There are bags near the camels.");

  await reporter.page.getByRole("button", { name: "Correct" }).click();
  await expect(reporter.page.getByRole("heading", { name: "Thank you!" })).toBeVisible();

  // Stored on the report with translations; the audio itself was not kept.
  const db = adminClient();
  const reporterId = await userIdOf(reporter.page);
  const { data: report } = await db
    .from("reports")
    .select("id, transcript_original, transcript_en, transcript_ar, keep_voice")
    .eq("reporter_id", reporterId)
    .single();
  expect(report).toMatchObject({ transcript_original: "There are bags near the camels.", transcript_ar: "توجد أكياس قرب الإبل.", keep_voice: false });
  const { data: kept } = await db.storage.from("audio").list("voice", { search: report!.id as string });
  expect(kept ?? []).toHaveLength(0);

  // Only one note per report, and only by its reporter.
  const upload = (token: string) =>
    request.post(`/api/reports/${report!.id}/voice`, {
      headers: { Authorization: `Bearer ${token}` },
      multipart: { audio: { name: "voice.webm", mimeType: "audio/webm", buffer: Buffer.alloc(4096, 1) } },
    });
  expect((await upload(await accessToken(reporter.page))).status()).toBe(409);
  const stranger = await newPerson(browser);
  await reportSpot(stranger.page);
  expect((await upload(await accessToken(stranger.page))).status()).toBe(404);

  // A responder sees the note on the spot card.
  const spotId = await spotOfReporter(reporterId);
  const responder = await newPerson(browser);
  await responder.page.goto("/responder");
  await responder.page.getByLabel("Invite code").fill(process.env.E2E_RESPONDER_CODE ?? "");
  await responder.page.getByRole("button", { name: "Sign in" }).click();
  const card = responder.page.getByRole("article").filter({ has: responder.page.locator(`#spot-${spotId}`) });
  await expect(card.getByText("Reporter's voice note")).toBeVisible();
  await expect(card).toContainText("There are bags near the camels.");

  for (const person of [reporter, stranger, responder]) {
    await person.context.close();
  }
});
