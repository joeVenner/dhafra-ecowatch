import { describe, expect, it } from "vitest";
import { computeInsights, INSIGHTS_DAYS, median, type InsightReport } from "@/lib/insights/aggregate";
import type { PublicSpot } from "@/lib/public/spots";

const spot = (overrides: Partial<PublicSpot> = {}): PublicSpot => ({
  status: "open",
  wasteTypes: ["plastic_bag"],
  amount: "small",
  animalRisk: "low",
  priorityLevel: "medium",
  reportCount: 1,
  lat: 23.041,
  lng: 53.796,
  firstReportedAt: "2026-12-01T06:00:00Z",
  cleanedAt: null,
  kgRemoved: null,
  bagsFilled: null,
  isSample: false,
  ...overrides,
});
const report = (createdAt: string, uiLanguage: string | null = "ar", channel = "web"): InsightReport => ({ createdAt, uiLanguage, channel });
const NOW = new Date("2026-12-08T12:00:00Z");

describe("median", () => {
  it("handles empty, odd and even lists", () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe("computeInsights", () => {
  it("returns zeros and empty days for no data", () => {
    const insights = computeInsights([], [], NOW);
    expect(insights.totals).toEqual({ spots: 0, open: 0, inProgress: 0, cleaned: 0, reports: 0, kgRemoved: 0, bagsFilled: 0, sampleSpots: 0 });
    expect(insights.medianHoursToClean).toBeNull();
    expect(insights.reportsByDay).toHaveLength(INSIGHTS_DAYS);
    expect(insights.reportsByDay.at(-1)).toEqual({ date: "2026-12-08", count: 0 });
    expect(insights.reportsByHour.every((count) => count === 0)).toBe(true);
  });

  it("counts statuses, kg, bags and median time to clean", () => {
    const insights = computeInsights(
      [
        spot(),
        spot({ status: "claimed" }),
        spot({ status: "pending_review" }),
        spot({ status: "cleaned", cleanedAt: "2026-12-01T08:00:00Z", kgRemoved: 2.25, bagsFilled: 1 }),
        spot({ status: "cleaned", cleanedAt: "2026-12-02T06:00:00Z", kgRemoved: 3, bagsFilled: 2 }),
      ],
      [],
      NOW,
    );
    expect(insights.totals).toMatchObject({ spots: 5, open: 1, inProgress: 2, cleaned: 2, kgRemoved: 5.3, bagsFilled: 3 });
    expect(insights.medianHoursToClean).toBe(13); // median of 2 h and 24 h
  });

  it("ignores impossible clean-up times", () => {
    const insights = computeInsights([spot({ status: "cleaned", cleanedAt: "2026-11-30T00:00:00Z" })], [], NOW);
    expect(insights.medianHoursToClean).toBeNull();
  });

  it("ranks waste types by spots, counting each type once per spot", () => {
    const insights = computeInsights(
      [spot({ wasteTypes: ["glass", "plastic_bag", "plastic_bag"] }), spot({ wasteTypes: ["plastic_bag"] }), spot({ wasteTypes: ["food_waste"] })],
      [],
      NOW,
    );
    expect(insights.wasteTypes).toEqual([
      { type: "plastic_bag", count: 2 },
      { type: "food_waste", count: 1 },
      { type: "glass", count: 1 },
    ]);
  });

  it("buckets reports by UAE day and hour", () => {
    const insights = computeInsights(
      [],
      [
        report("2026-12-07T21:30:00Z"), // 01:30 on 8 Dec in the UAE
        report("2026-12-08T05:00:00Z", "en"), // 09:00 on 8 Dec
        report("2026-11-01T05:00:00Z", null, "qr"), // outside the 14 days: hour and language still count
        report("not a date"),
      ],
      NOW,
    );
    expect(insights.reportsByDay.at(-1)).toEqual({ date: "2026-12-08", count: 2 });
    expect(insights.reportsByHour[1]).toBe(1);
    expect(insights.reportsByHour[9]).toBe(2);
    expect(insights.languages).toEqual({ ar: 1, en: 1, unknown: 1 });
    expect(insights.channels).toEqual({ web: 2, qr: 1, whatsapp: 0 });
    expect(insights.totals.reports).toBe(4);
  });

  it("lists repeat-report hotspots that are not yet cleaned, most reported first", () => {
    const insights = computeInsights(
      [spot({ reportCount: 3 }), spot({ reportCount: 5, status: "cleaned", cleanedAt: "2026-12-02T00:00:00Z" }), spot({ reportCount: 4, lat: 23.5 }), spot()],
      [],
      NOW,
    );
    expect(insights.hotspots.map((hotspot) => hotspot.reportCount)).toEqual([4, 3]);
  });

  it("counts clean-ups per day on the same days as reports, ignoring older ones", () => {
    const insights = computeInsights(
      [
        spot({ status: "cleaned", cleanedAt: "2026-12-08" }),
        spot({ status: "cleaned", cleanedAt: "2026-12-08T09:00:00Z" }),
        spot({ status: "cleaned", cleanedAt: "2026-11-01" }),
        spot({ status: "open", cleanedAt: null }),
      ],
      [],
      NOW,
    );
    expect(insights.cleanedByDay.map((day) => day.date)).toEqual(insights.reportsByDay.map((day) => day.date));
    expect(insights.cleanedByDay.at(-1)).toEqual({ date: "2026-12-08", count: 2 });
    expect(insights.cleanedByDay.reduce((sum, day) => sum + day.count, 0)).toBe(2);
  });

  it("counts sample spots so every page can label them", () => {
    const insights = computeInsights([spot({ isSample: true }), spot({ isSample: true }), spot()], [], NOW);
    expect(insights.totals.sampleSpots).toBe(2);
    expect(insights.totals.spots).toBe(3);
  });
});
