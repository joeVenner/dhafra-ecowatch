import { describe, expect, it } from "vitest";
import { roundCoordinate, roundLatLng } from "@/lib/privacy/rounding";
import { distanceMeters, isValidLatLng } from "@/lib/rules/geo";
import { earnedBadges, pointsFor } from "@/lib/rules/points";
import { levelLabel, maxLevel } from "@/lib/rules/priority";
import { sortWorklist, type WorklistItem } from "@/lib/rules/worklist";

describe("location rounding", () => {
  it("rounds to 3 decimals by default", () => {
    expect(roundLatLng({ lat: 23.123456, lng: 53.987654 })).toEqual({ lat: 23.123, lng: 53.988 });
  });

  it("rounds negative coordinates and supports 0 to 4 decimals", () => {
    expect(roundLatLng({ lat: -33.86787, lng: -151.20732 }, 4)).toEqual({ lat: -33.8679, lng: -151.2073 });
    expect(roundCoordinate(23.6, 0)).toBe(24);
  });

  it("rejects out-of-range points", () => {
    expect(() => roundLatLng({ lat: 200, lng: 0 })).toThrow(RangeError);
  });

  it("never returns negative zero", () => {
    expect(Object.is(roundCoordinate(-0.0001), 0)).toBe(true);
  });

  it("refuses precision that would expose exact locations", () => {
    expect(() => roundCoordinate(23.1, 5)).toThrow(RangeError);
    expect(() => roundCoordinate(23.1, 2.5)).toThrow(RangeError);
    expect(() => roundCoordinate(23.1, -1)).toThrow(RangeError);
  });

  it("rejects non-finite coordinates", () => {
    expect(() => roundCoordinate(Number.NaN)).toThrow(RangeError);
  });
});

describe("geo", () => {
  it("measures about 111 m per 0.001 degrees of latitude", () => {
    const d = distanceMeters({ lat: 23.1, lng: 53.8 }, { lat: 23.101, lng: 53.8 });
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(112);
  });

  it("returns zero for the same point", () => {
    expect(distanceMeters({ lat: 23.1, lng: 53.8 }, { lat: 23.1, lng: 53.8 })).toBe(0);
  });

  it("validates coordinate ranges", () => {
    expect(isValidLatLng({ lat: 23.1, lng: 53.8 })).toBe(true);
    expect(isValidLatLng({ lat: -91, lng: 0 })).toBe(false);
    expect(isValidLatLng({ lat: 0, lng: 181 })).toBe(false);
    expect(isValidLatLng({ lat: Number.NaN, lng: 0 })).toBe(false);
  });
});

describe("worklist order", () => {
  const item = (id: string, priorityLevel: WorklistItem["priorityLevel"], priorityScore: number, iso: string): WorklistItem => ({
    id,
    priorityLevel,
    priorityScore,
    firstReportedAt: new Date(iso),
  });

  it("sorts by level, then score, then oldest first, then id", () => {
    const sorted = sortWorklist([
      item("e", "medium", 35, "2026-12-12T08:00:00Z"),
      item("b", "high", 60, "2026-12-12T09:00:00Z"),
      item("a", "critical", 85, "2026-12-12T10:00:00Z"),
      item("c", "high", 60, "2026-12-12T08:00:00Z"),
      item("d", "high", 66, "2026-12-12T11:00:00Z"),
      item("f", "high", 60, "2026-12-12T08:00:00Z"),
    ]);
    expect(sorted.map((x) => x.id)).toEqual(["a", "d", "c", "f", "b", "e"]);
  });

  it("does not mutate its input", () => {
    const input = [item("x", "low", 10, "2026-12-12T08:00:00Z"), item("y", "high", 60, "2026-12-12T08:00:00Z")];
    sortWorklist(input);
    expect(input.map((x) => x.id)).toEqual(["x", "y"]);
  });
});

describe("points and badges", () => {
  it("awards the spec's points", () => {
    expect(pointsFor("confirmedReport")).toBe(10);
    expect(pointsFor("reportedSpotCleaned")).toBe(50);
    expect(pointsFor("verifiedCleanup")).toBe(20);
  });

  it("awards badges at their thresholds", () => {
    expect(earnedBadges({ confirmedReports: 4, verifiedCleanups: 0, points: 299 })).toEqual([]);
    expect(earnedBadges({ confirmedReports: 5, verifiedCleanups: 1, points: 300 }).map((b) => b.id)).toEqual([
      "dune_guardian",
      "camel_friend",
      "hero_of_al_dhafra",
    ]);
  });
});

describe("priority helpers", () => {
  it("compares levels and labels them in both languages", () => {
    expect(maxLevel("low", "high")).toBe("high");
    expect(maxLevel("critical", "medium")).toBe("critical");
    expect(levelLabel("critical")).toEqual({ en: "Critical", ar: "حرجة" });
  });
});
