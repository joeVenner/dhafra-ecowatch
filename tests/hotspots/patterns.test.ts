import { describe, expect, it } from "vitest";
import { isUsableDraft, preventionFacts } from "@/lib/hotspots/prevention";
import { findPatterns, groupNearby, HOTSPOT_MIN_SPOTS, type PatternSpot } from "@/lib/hotspots/patterns";

// 2026-12-12 is a Saturday, 2026-12-09 a Wednesday (UAE time).
function spot(lat: number, overrides: Partial<PatternSpot> = {}): PatternSpot {
  return {
    lat,
    lng: 53.7,
    status: "open",
    wasteTypes: ["plastic_bag"],
    animalRisk: "medium",
    reportCount: 1,
    firstReportedAt: "2026-12-12T08:00:00Z",
    cleanedAt: null,
    isSample: false,
    ...overrides,
  };
}

describe("groupNearby", () => {
  it("groups spots within 1.5 km and keeps distant ones apart", () => {
    const groups = groupNearby([spot(23.0), spot(23.01), spot(23.02), spot(23.5)]);
    expect(groups.map((group) => group.length).sort()).toEqual([1, 3]);
  });
});

describe("groupNearby bounds", () => {
  it("never chains a line of spots into one long hotspot", () => {
    // 20 spots 1 km apart along a road: single linkage would make one 19 km group.
    const line = Array.from({ length: 20 }, (_, index) => spot(23 + index * 0.009));
    expect(Math.max(...groupNearby(line).map((group) => group.length))).toBeLessThanOrEqual(3);
  });
});

describe("findPatterns", () => {
  it("calls a place a hotspot only from the minimum number of spots", () => {
    const few = Array.from({ length: HOTSPOT_MIN_SPOTS - 1 }, (_, index) => spot(23 + index / 1000));
    expect(findPatterns(few).hotspots).toEqual([]);
    const enough = Array.from({ length: HOTSPOT_MIN_SPOTS }, (_, index) => spot(23 + index / 1000));
    expect(findPatterns(enough).hotspots).toHaveLength(1);
  });

  it("describes a hotspot: counts, litter that came back, risk, types, weekend share", () => {
    const spots = [
      spot(23.0, { status: "cleaned", cleanedAt: "2026-12-05T10:00:00Z", firstReportedAt: "2026-12-01T10:00:00Z", wasteTypes: ["rope_or_net"] }),
      spot(23.001, { firstReportedAt: "2026-12-09T10:00:00Z", animalRisk: "high", reportCount: 3 }),
      spot(23.002),
      spot(23.003, { wasteTypes: ["plastic_bag", "food_waste"] }),
      spot(23.004, { isSample: true, firstReportedAt: "2026-12-02T10:00:00Z" }),
    ];
    const [hotspot] = findPatterns(spots).hotspots;
    expect(hotspot).toMatchObject({ spots: 5, reports: 7, open: 4, cleaned: 1, cameBack: 2, highRisk: 1, samples: 1, weekendShare: 40, weekendSpots: 2 });
    expect(hotspot.types[0]).toEqual({ type: "plastic_bag", count: 4 });
    expect(hotspot.firstSeen).toBe("2026-12-01T10:00:00Z");
    // Keyed by the smallest member, so the key survives new spots elsewhere in the group.
    expect(hotspot.key).toBe("23.000,53.700");
    expect(findPatterns([...spots, spot(23.005)]).hotspots[0].key).toBe("23.000,53.700");
  });

  it("counts weekdays in UAE time", () => {
    // 21:00 UTC Friday is already Saturday in the UAE.
    const patterns = findPatterns([spot(23.0, { firstReportedAt: "2026-12-11T21:00:00Z" })]);
    expect(patterns.byWeekday[6]).toBe(1);
  });

  it("only counts litter as back when it is near a spot cleaned before it", () => {
    const far = [
      spot(23.0, { status: "cleaned", cleanedAt: "2026-12-05T10:00:00Z", firstReportedAt: "2026-12-01T10:00:00Z" }),
      ...Array.from({ length: 4 }, (_, index) => spot(23.004 + index / 1000)),
    ];
    expect(findPatterns(far).hotspots[0].cameBack).toBe(0);
  });

  it("handles no spots", () => {
    expect(findPatterns([])).toEqual({ spots: 0, samples: 0, hotspots: [], byWeekday: [0, 0, 0, 0, 0, 0, 0], types: [] });
  });
});

describe("prevention facts and drafts", () => {
  it("tells the AI counts and types only, never where", () => {
    const [hotspot] = findPatterns(Array.from({ length: 5 }, (_, index) => spot(23.123 + index / 1000))).hotspots;
    const facts = preventionFacts(hotspot);
    expect(facts).not.toContain("23.12");
    expect(facts).not.toContain("53.7");
    expect(JSON.parse(facts)).toMatchObject({ spots_so_far: 5, top_waste_types: [{ type: "plastic_bag", count: 5 }], sample_spots_included: 0 });
  });

  it("refuses drafts that carry a link or a phone number", () => {
    const draft = { sign_en: "Take it home", sign_ar: "خذها معك", post_en: "Thanks", post_ar: "شكراً", why_en: "5 spots", why_ar: "5 مواقع" };
    expect(isUsableDraft(draft)).toBe(true);
    expect(isUsableDraft({ ...draft, post_en: "Report at www.example.com" })).toBe(false);
    expect(isUsableDraft({ ...draft, sign_ar: "اتصل 800 1234" })).toBe(false);
  });
});
