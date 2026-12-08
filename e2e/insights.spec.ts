import { expect, test } from "@playwright/test";
import { adminClient, newPerson, reportSpot, spotOfReporter, userIdOf } from "./helpers";

/** US-7 insights and US-8 export: public, aggregated, rounded, no personal data. */
test("insights page and exports show public, anonymised data", async ({ browser, request }) => {
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);

  const viewer = await newPerson(browser);
  await viewer.page.goto("/insights");
  await expect(viewer.page.getByRole("heading", { level: 1, name: "Insights" })).toBeVisible();
  const reportsTile = viewer.page.locator("dl > div", { hasText: "Reports" }).first();
  await expect(reportsTile.locator("dd")).not.toHaveText("0");
  await expect(viewer.page.getByRole("region", { name: "Top waste types (spots)" })).toContainText("Plastic bags");
  await expect(viewer.page.getByRole("region", { name: "Reports per day, last 14 days" })).toBeVisible();
  await expect(viewer.page.getByRole("link", { name: "CSV (spreadsheet)" })).toHaveAttribute("href", "/api/export.csv");

  const insights = (await (await request.get("/api/insights")).json()) as { totals: { reports: number; spots: number } };
  expect(insights.totals.reports).toBeGreaterThanOrEqual(1);
  expect(insights.totals.spots).toBeGreaterThanOrEqual(1);

  const csv = await request.get("/api/export.csv");
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(csv.headers()["content-disposition"]).toMatch(/attachment; filename="dhafra-ecowatch-spots-\d{4}-\d{2}-\d{2}\.csv"/);
  const lines = (await csv.text()).replace(/^﻿/, "").trimEnd().split("\r\n");
  expect(lines[0]).toBe("status,lat,lng,waste_types,amount,animal_risk,priority_level,report_count,first_reported_on,cleaned_on,kg_removed,bags_filled,is_sample");
  expect(lines.length).toBeGreaterThan(1);
  for (const line of lines.slice(1)) {
    const [, lat, lng] = line.split(",");
    expect(Number(Number(lat).toFixed(3))).toBe(Number(lat));
    expect(Number(Number(lng).toFixed(3))).toBe(Number(lng));
  }

  const geo = (await (await request.get("/api/export.geojson")).json()) as {
    type: string;
    features: { geometry: { coordinates: [number, number] }; properties: Record<string, unknown> }[];
  };
  expect(geo.type).toBe("FeatureCollection");
  expect(geo.features.length).toBe(lines.length - 1);
  const text = JSON.stringify(geo);
  for (const forbidden of ["reporter", "photo", "nickname", "claimed_by", "\"id\""]) {
    expect(text).not.toContain(forbidden);
  }

  await reporter.context.close();
  await viewer.context.close();
});

test("flagged spots and their reports drop out of insights and exports", async ({ browser, request }) => {
  const reporter = await newPerson(browser);
  await reportSpot(reporter.page);
  const spotId = await spotOfReporter(await userIdOf(reporter.page));
  type Totals = { totals: { reports: number; spots: number } };
  const before = (await (await request.get("/api/insights")).json()) as Totals;
  const csvBefore = (await (await request.get("/api/export.csv")).text()).trimEnd().split("\r\n").length;

  const db = adminClient();
  const { data: spot } = await db.from("spots").select("report_count").eq("id", spotId).single();
  await db.from("spots").update({ status: "flagged" }).eq("id", spotId);
  try {
    const after = (await (await request.get("/api/insights")).json()) as Totals;
    expect(after.totals.spots).toBe(before.totals.spots - 1);
    expect(after.totals.reports).toBe(before.totals.reports - (spot?.report_count as number));
    const csvAfter = (await (await request.get("/api/export.csv")).text()).trimEnd().split("\r\n").length;
    expect(csvAfter).toBe(csvBefore - 1);
  } finally {
    await db.from("spots").update({ status: "open" }).eq("id", spotId);
    await reporter.context.close();
  }
});
