import { expect, test } from "@playwright/test";
import { adminClient, bearer, createStaff, newPerson } from "./helpers";

interface HotspotBody {
  readonly spots: number;
  readonly hotspots: readonly { readonly key: string; readonly spots: number }[];
}

test.afterAll(async () => {
  await adminClient().from("ai_spend_events").delete().eq("tool", "hotspots");
});

/** Patterns so far for supervisors: counted from rounded locations, AI drafts on the budget. */
test("supervisors see hotspots and get bilingual prevention drafts; workers do not", async ({ browser, request }) => {
  const worker = await createStaff("responder");
  expect((await request.get("/api/supervise/hotspots", { headers: bearer(worker.token) })).status()).toBe(403);
  expect((await request.get("/api/supervise/hotspots")).status()).toBe(401);

  // Five sample spots within a few hundred metres, far from every other test spot.
  const db = adminClient();
  const ids: string[] = [];
  for (let index = 0; index < 5; index += 1) {
    const { data, error } = await db
      .from("spots")
      .insert({
        location: `SRID=4326;POINT(53.9 ${(23.2 + index * 0.002).toFixed(4)})`,
        waste_types: ["plastic_bag"],
        amount: "small",
        animal_risk: "high",
        priority_level: "high",
        priority_score: 70,
        is_demo: true,
      })
      .select("id")
      .single();
    expect(error).toBeNull();
    ids.push((data as { id: string }).id);
  }

  const supervisor = await createStaff("supervisor");
  const response = await request.get("/api/supervise/hotspots", { headers: bearer(supervisor.token) });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = (await response.json()) as HotspotBody;
  const hotspot = body.hotspots.find((candidate) => candidate.key.startsWith("23.20"));
  expect(hotspot?.spots).toBe(5);
  const text = JSON.stringify(body);
  for (const id of ids) {
    expect(text).not.toContain(id);
  }

  const draft = await request.post("/api/supervise/hotspots/prevention", { headers: bearer(supervisor.token), data: { key: hotspot?.key } });
  expect(draft.status()).toBe(200);
  const drafted = await draft.json();
  expect(drafted.status).toBe("ready");
  expect(drafted.draft.sign.en).toContain("camels");
  expect(drafted.draft.sign.ar.length).toBeGreaterThan(0);

  // Unknown places and extra fields are refused.
  await new Promise((resolve) => setTimeout(resolve, 5100));
  expect((await request.post("/api/supervise/hotspots/prevention", { headers: bearer(supervisor.token), data: { key: "1.000,1.000" } })).status()).toBe(404);
  expect((await request.post("/api/supervise/hotspots/prevention", { headers: bearer(supervisor.token), data: { key: "x", note: "hi" } })).status()).toBe(400);
  expect((await request.post("/api/supervise/hotspots/prevention", { headers: bearer(supervisor.token), data: { key: "not-a-key" } })).status()).toBe(400);

  // Sample spots are disclosed by an (i) beside the totals.
  const visitor = await newPerson(browser);
  await visitor.page.goto("/insights");
  const info = visitor.page.getByRole("button", { name: "About sample data" });
  await expect(info).toHaveAccessibleDescription(/sample spots generated for the demo/);
  const tip = visitor.page.getByRole("tooltip");
  await expect(tip).toHaveCount(0);
  // Mouse: hover opens, Escape closes from anywhere, moving away closes.
  await info.hover();
  await expect(tip).toBeVisible();
  await visitor.page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);
  await visitor.page.mouse.move(0, 0);
  await info.hover();
  await expect(tip).toBeVisible();
  await visitor.page.mouse.move(0, 0);
  await expect(tip).toHaveCount(0);
  await visitor.context.close();

  // Phone: tap opens, tap again closes, a tap elsewhere closes, and the note never makes the page scroll sideways.
  const phone = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });
  await phone.addInitScript(() => {
    window.localStorage.setItem("dhafra.language", "en");
    window.localStorage.setItem("dhafra.onboarding.done", "1");
  });
  const phonePage = await phone.newPage();
  await phonePage.goto("/insights");
  const phoneInfo = phonePage.getByRole("button", { name: "About sample data" });
  const phoneTip = phonePage.getByRole("tooltip");
  await phoneInfo.tap();
  await expect(phoneTip).toBeVisible();
  expect(await phonePage.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await phoneInfo.tap();
  await expect(phoneTip).toHaveCount(0);
  await phoneInfo.tap();
  await expect(phoneTip).toBeVisible();
  await phonePage.getByRole("heading", { level: 1 }).tap();
  await expect(phoneTip).toHaveCount(0);
  await phone.close();

  // A disabled supervisor keeps the token but is refused.
  expect((await db.from("profiles").update({ is_disabled: true }).eq("id", supervisor.userId)).error).toBeNull();
  const disabled = await request.get("/api/supervise/hotspots", { headers: bearer(supervisor.token) });
  expect(disabled.status()).toBe(403);

  await db.from("spots").delete().in("id", ids);
});
