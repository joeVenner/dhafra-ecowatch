import { describe, expect, it } from "vitest";
import { DEMO_DAYS, DEMO_PHOTOS, DEMO_REPORTER_COUNT, DEMO_SPOT_COUNT, DEMO_WORKER_NAMES, planDemo } from "@/lib/demo/plan";

const NOW = new Date("2026-12-08T12:00:00Z");
const plan = planDemo(NOW);

describe("sample data plan", () => {
  it("is deterministic for the same seed and time", () => {
    expect(planDemo(NOW)).toEqual(plan);
    expect(planDemo(NOW, 1)).not.toEqual(plan);
  });

  it("keeps each spot's reports in order and before now, never piled onto the same minute", () => {
    for (const spot of plan.spots) {
      const times = spot.reports.map((report) => Date.parse(report.createdAt));
      for (let index = 1; index < times.length; index += 1) {
        expect(times[index]).toBeGreaterThan(times[index - 1]);
      }
      expect(Math.max(...times)).toBeLessThan(NOW.getTime());
    }
  });

  it("spreads spots over the window, never in the future", () => {
    expect(plan.spots).toHaveLength(DEMO_SPOT_COUNT);
    const oldest = NOW.getTime() - (DEMO_DAYS + 1) * 86_400_000;
    for (const spot of plan.spots) {
      const times = [spot.firstReportedAt, spot.lastReportedAt, spot.cleanedAt, spot.claimedAt, ...spot.reports.map((report) => report.createdAt)].filter(
        (value): value is string => value !== null,
      );
      for (const time of times) {
        expect(Date.parse(time)).toBeLessThan(NOW.getTime());
        expect(Date.parse(time)).toBeGreaterThan(oldest);
      }
      expect(spot.reports.length).toBeGreaterThanOrEqual(1);
      expect(spot.reports[0].createdAt).toBe(spot.firstReportedAt);
    }
  });

  it("keeps every status consistent with the app's rules", () => {
    for (const spot of plan.spots) {
      expect(spot.cleanedAt !== null).toBe(spot.status === "cleaned");
      if (spot.status === "cleaned") {
        expect(spot.cleanup?.decidedAt).toBe(spot.cleanedAt);
        expect(Date.parse(spot.cleanedAt ?? "")).toBeGreaterThan(Date.parse(spot.firstReportedAt));
      }
      if (spot.status === "pending_review") {
        expect(spot.cleanup?.decidedAt).toBeNull();
      }
      if (spot.status === "claimed" || spot.status === "pending_review") {
        expect(spot.claimedBy).not.toBeNull();
      } else {
        expect(spot.claimedBy).toBeNull();
      }
      expect(spot.score).toBeGreaterThanOrEqual(0);
      expect(spot.score).toBeLessThanOrEqual(100);
    }
  });

  it("has a realistic mix: most older spots cleaned, some open, a few to review", () => {
    const count = (status: string) => plan.spots.filter((spot) => spot.status === status).length;
    expect(count("cleaned")).toBeGreaterThan(DEMO_SPOT_COUNT * 0.4);
    expect(count("open")).toBeGreaterThan(5);
    expect(plan.spots.some((spot) => spot.needsReview)).toBe(true);
  });

  it("awards points like the app: 10 per report, 50 when cleaned, 20 per clean-up", () => {
    const reports = plan.spots.reduce((sum, spot) => sum + spot.reports.length, 0);
    const cleaned = plan.spots.filter((spot) => spot.status === "cleaned").length;
    expect(plan.reporterPoints).toHaveLength(DEMO_REPORTER_COUNT);
    expect(plan.reporterPoints.reduce((sum, value) => sum + value, 0)).toBe(reports * 10 + cleaned * 50);
    expect(plan.workerPoints).toHaveLength(DEMO_WORKER_NAMES.length);
    expect(plan.workerPoints.reduce((sum, value) => sum + value, 0)).toBe(cleaned * 20);
  });

  it("gives every sample report a matching photo and AI description", () => {
    const plan = planDemo(NOW);
    for (const spot of plan.spots) {
      for (const report of spot.reports) {
        expect(DEMO_PHOTOS).toContain(report.photo);
        expect(report.ai.waste_types).toEqual(spot.wasteTypes);
        expect(report.ai.title_en.length).toBeGreaterThan(0);
        expect(report.ai.reason_ar.length).toBeGreaterThan(0);
        expect(report.ai.hazard_detail === "none").toBe(!spot.isHazard);
      }
    }
  });
});
