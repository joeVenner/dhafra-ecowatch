import { describe, expect, it } from "vitest";
import { summarise, toPublicSpots, withPublicDates, type PublicSpotRow } from "@/lib/public/spots";

const row = (overrides: Partial<PublicSpotRow> & { id: string }): PublicSpotRow => ({
  status: "open",
  waste_types: ["plastic_bag"],
  amount: "small",
  animal_risk: "high",
  priority_level: "high",
  report_count: 1,
  lat: "23.041",
  lng: "53.796",
  first_reported_at: "2026-12-07T10:00:00Z",
  cleaned_at: null,
  kg_removed: null,
  bags_filled: null,
  ...overrides,
});

describe("toPublicSpots", () => {
  it("never includes the spot id", () => {
    expect(toPublicSpots([row({ id: "secret-id" })], 3)[0]).not.toHaveProperty("id");
  });

  it("parses numeric strings from the view", () => {
    expect(toPublicSpots([row({ id: "a" })], 3)[0]).toMatchObject({ lat: 23.041, lng: 53.796, wasteTypes: ["plastic_bag"] });
  });

  it("never publishes more precision than configured, even if the view leaks it", () => {
    const [spot] = toPublicSpots([row({ id: "a", lat: 23.0412345, lng: 53.7956789 })], 3);
    expect(spot).toMatchObject({ lat: 23.041, lng: 53.796 });
    const [coarse] = toPublicSpots([row({ id: "b", lat: 23.0412345, lng: 53.7956789 })], 2);
    expect(coarse).toMatchObject({ lat: 23.04, lng: 53.8 });
  });

  it("drops flagged, malformed and out-of-range rows", () => {
    const rows = [
      row({ id: "flagged", status: "flagged" }),
      row({ id: "nan", lat: "x" }),
      row({ id: "range", lat: 123 }),
      row({ id: "type", waste_types: ["unicorn"] }),
      row({ id: "ok" }),
    ];
    expect(toPublicSpots(rows, 3)).toHaveLength(1);
  });

  it("refuses unsafe precision settings by dropping everything", () => {
    expect(toPublicSpots([row({ id: "a" })], 6)).toEqual([]);
  });
});

describe("summarise", () => {
  it("counts open, in progress, cleaned and reports", () => {
    const spots = toPublicSpots(
      [
        row({ id: "a", report_count: 3 }),
        row({ id: "b", status: "claimed" }),
        row({ id: "c", status: "pending_review" }),
        row({ id: "d", status: "cleaned", cleaned_at: "2026-12-08T10:00:00Z" }),
      ],
      3,
    );
    expect(summarise(spots)).toEqual({ open: 1, inProgress: 2, cleaned: 1, reports: 6 });
  });
});

import { MARKER_STYLES, markerKind } from "@/lib/public/marker";

describe("markerKind", () => {
  it("shows cleaned and in-progress spots by status, open spots by priority", () => {
    expect(markerKind("cleaned", "critical")).toBe("cleaned");
    expect(markerKind("claimed", "low")).toBe("in_progress");
    expect(markerKind("pending_review", "low")).toBe("in_progress");
    expect(markerKind("open", "critical")).toBe("critical");
  });

  it("gives every marker a distinct mark", () => {
    const symbols = Object.values(MARKER_STYLES).map((style) => JSON.stringify(style.mark));
    expect(new Set(symbols).size).toBe(symbols.length);
  });
});

describe("withPublicDates", () => {
  it("cuts timestamps to the UTC day", () => {
    const [spot] = toPublicSpots([row({ id: "a", status: "cleaned", first_reported_at: "2026-12-07T10:42:13Z", cleaned_at: "2026-12-08T23:59:00+04:00" })], 3);
    expect(withPublicDates(spot)).toMatchObject({ firstReportedAt: "2026-12-07", cleanedAt: "2026-12-08" });
    expect(withPublicDates({ ...spot, cleanedAt: null }).cleanedAt).toBeNull();
  });
});
