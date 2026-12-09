import { describe, expect, it } from "vitest";
import { answerQuery, toQueryView, type AskQueryView } from "@/lib/ask/answer";
import type { PatternSpot } from "@/lib/hotspots/patterns";

const NOW = new Date("2026-12-10T12:00:00Z");

function spot(daysAgo: number, overrides: Partial<PatternSpot> = {}): PatternSpot {
  return {
    lat: 23 + daysAgo / 1000,
    lng: 53.7,
    status: "open",
    wasteTypes: ["plastic_bag"],
    animalRisk: "medium",
    reportCount: 1,
    firstReportedAt: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString(),
    cleanedAt: null,
    isSample: false,
    ...overrides,
  };
}

const query = (overrides: Partial<AskQueryView>): AskQueryView => ({ intent: "spots_reported", periodDays: null, wasteType: null, animalRisk: null, ...overrides });

const spots = [
  spot(1),
  spot(3, { wasteTypes: ["rope_or_net"], animalRisk: "high" }),
  spot(10, { status: "cleaned", cleanedAt: new Date(NOW.getTime() - 6 * 86_400_000).toISOString() }),
  spot(40, { isSample: true }),
];

describe("answerQuery", () => {
  it("counts spots reported in a period and by filter", () => {
    expect(answerQuery(spots, query({}), NOW)).toMatchObject({ count: 4, samples: 1 });
    expect(answerQuery(spots, query({ periodDays: 7 }), NOW).count).toBe(2);
    expect(answerQuery(spots, query({ wasteType: "rope_or_net" }), NOW).count).toBe(1);
    expect(answerQuery(spots, query({ animalRisk: "high" }), NOW).count).toBe(1);
  });

  it("counts clean-ups in the period with the median days to clean", () => {
    expect(answerQuery(spots, query({ intent: "spots_cleaned", periodDays: 7 }), NOW)).toMatchObject({ count: 1, medianDaysToClean: 4 });
    expect(answerQuery(spots, query({ intent: "spots_cleaned", periodDays: 1 }), NOW)).toMatchObject({ count: 0, medianDaysToClean: null });
  });

  it("counts spots still open and the oldest waiting", () => {
    expect(answerQuery(spots, query({ intent: "spots_open" }), NOW)).toMatchObject({ count: 3, oldestOpenDays: 40 });
  });

  it("gives the waste mix and weekdays for the period", () => {
    const mix = answerQuery(spots, query({ intent: "waste_mix" }), NOW);
    expect(mix.types[0]).toEqual({ type: "plastic_bag", count: 3 });
    const days = answerQuery(spots, query({ intent: "busiest_days" }), NOW);
    expect(days.byWeekday.reduce((sum, value) => sum + value, 0)).toBe(4);
  });

  it("answers nothing for unsupported questions", () => {
    expect(answerQuery(spots, query({ intent: "unsupported" }), NOW)).toMatchObject({ count: 0, types: [], hotspots: 0 });
  });
});

describe("toQueryView", () => {
  it("drops a period where it has no meaning and filters for unsupported questions", () => {
    expect(toQueryView({ intent: "spots_open", period_days: 7, waste_type: "plastic_bag", animal_risk: null })).toEqual({ intent: "spots_open", periodDays: null, wasteType: "plastic_bag", animalRisk: null });
    expect(toQueryView({ intent: "unsupported", period_days: 7, waste_type: "plastic_bag", animal_risk: "high" })).toEqual({ intent: "unsupported", periodDays: null, wasteType: null, animalRisk: null });
  });
});
