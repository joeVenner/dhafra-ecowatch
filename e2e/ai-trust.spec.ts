import { expect, test } from "@playwright/test";
import { TEST_LOCATION } from "../playwright.config";
import { adminClient, newPerson, reportSpot, userIdOf } from "./helpers";

/** About 1 km from the shared test spot: these reports stay open and must not merge into it. */
const OWN_LOCATION = { ...TEST_LOCATION, latitude: TEST_LOCATION.latitude + 0.01 };

interface TrustTotals {
  readonly photos: { readonly count: number };
  readonly confirmations: { readonly count: number };
}

/**
 * The AI trust panel counts real model answers only: the demo-mode mock (every E2E report)
 * and seeded sample data never move the numbers, and only totals leave the server.
 */
test("the AI trust totals count real model answers only and expose no ids", async ({ browser, request }) => {
  const read = async (): Promise<TrustTotals> => (await (await request.get("/api/ai-trust")).json()) as TrustTotals;
  const before = await read();

  const reporter = await newPerson(browser, { location: OWN_LOCATION });
  await reportSpot(reporter.page);
  const reporterId = await userIdOf(reporter.page);
  const db = adminClient();
  const { data: report, error } = await db.from("reports").select("id").eq("reporter_id", reporterId).single();
  expect(error).toBeNull();
  const reportId = (report as { id: string }).id;

  // The report went through the demo mock: it must not count as an AI answer.
  const afterMock = await read();
  expect(afterMock.photos.count).toBe(before.photos.count);
  expect(afterMock.confirmations.count).toBe(before.confirmations.count);

  // The same report answered by a real model (written directly, as the live route would).
  const labels = { waste_present: true, waste_types: ["plastic_bag"], amount: "small" };
  expect(
    (
      await db.from("ai_analyses").insert({
        report_id: reportId,
        kind: "vision",
        model: "e2e-real-model",
        prompt_version: "e2e",
        output: { plausibility: "ok", confidence: "high" },
        latency_ms: 2000,
      })
    ).error,
  ).toBeNull();
  expect((await db.from("label_events").insert({ report_id: reportId, actor_role: "reporter", ai_labels: labels, human_labels: labels, agreed: true })).error).toBeNull();

  const response = await request.get("/api/ai-trust");
  const after = (await response.json()) as TrustTotals;
  expect(after.photos.count).toBe(before.photos.count + 1);
  expect(after.confirmations.count).toBeGreaterThanOrEqual(before.confirmations.count + 1);
  const text = JSON.stringify(after);
  expect(text).not.toContain(reportId);
  expect(text).not.toContain(reporterId);
  await reporter.context.close();

  // A sample report never counts, even with an answer from a real model.
  const sampler = await newPerson(browser, { location: OWN_LOCATION });
  await reportSpot(sampler.page);
  const samplerId = await userIdOf(sampler.page);
  const { data: sample } = await db.from("reports").select("id").eq("reporter_id", samplerId).single();
  const sampleId = (sample as { id: string }).id;
  expect((await db.from("reports").update({ is_demo: true }).eq("id", sampleId)).error).toBeNull();
  expect(
    (
      await db.from("ai_analyses").insert({
        report_id: sampleId,
        kind: "vision",
        model: "e2e-real-model",
        prompt_version: "e2e",
        output: { plausibility: "ok", confidence: "high" },
        latency_ms: 2000,
      })
    ).error,
  ).toBeNull();
  expect((await read()).photos.count).toBe(after.photos.count);
  await sampler.context.close();
});

test("the landing page shows what the AI does, one real answer, and links to the live panel", async ({ browser }) => {
  const { context, page } = await newPerson(browser);
  await page.goto("/");
  const section = page.getByRole("region", { name: "The AI does the slow parts. People make the call." });
  await expect(section).toBeVisible();
  await expect(section.getByRole("heading", { level: 3 })).toHaveCount(5);
  await expect(section).toContainText("Rope and net waste");
  await expect(section.getByRole("img", { name: /blue rope and green netting/ })).toBeVisible();
  await section.getByRole("link", { name: "See how the AI is doing" }).click();
  await expect(page).toHaveURL(/\/ai$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How our AI is doing");
  await expect(page.getByRole("heading", { name: "How to read these numbers" })).toBeVisible();
  await context.close();
});
