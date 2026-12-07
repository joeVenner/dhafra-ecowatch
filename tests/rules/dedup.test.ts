import { describe, expect, it } from "vitest";
import { mergeWasteTypes, selectDedupTarget, type DedupCandidate } from "@/lib/rules/dedup";
import { SPOT_STATUSES } from "@/lib/rules/types";

const spot = (overrides: Partial<DedupCandidate>): DedupCandidate => ({
  id: "s1",
  status: "open",
  wasteTypes: ["plastic_bag"],
  distanceM: 10,
  ...overrides,
});

describe("selectDedupTarget", () => {
  it("merges into a spot exactly on the radius boundary", () => {
    expect(selectDedupTarget([spot({ distanceM: 50 })], ["plastic_bag"], 50)?.id).toBe("s1");
  });

  it("does not merge just outside the radius", () => {
    expect(selectDedupTarget([spot({ distanceM: 50.01 })], ["plastic_bag"], 50)).toBeNull();
  });

  it("does not merge when no waste type overlaps", () => {
    expect(selectDedupTarget([spot({ wasteTypes: ["glass"] })], ["plastic_bag"], 50)).toBeNull();
  });

  it("merges when at least one waste type overlaps", () => {
    const target = selectDedupTarget([spot({ wasteTypes: ["glass", "food_waste"] })], ["food_waste", "rope_or_net"], 50);
    expect(target?.id).toBe("s1");
  });

  it.each(["pending_review", "cleaned", "flagged"] as const)("never merges into a %s spot", (status) => {
    expect(selectDedupTarget([spot({ status })], ["plastic_bag"], 50)).toBeNull();
  });

  it("merges into open and claimed spots only", () => {
    const mergeable = SPOT_STATUSES.filter((status) => selectDedupTarget([spot({ status })], ["plastic_bag"], 50) !== null);
    expect(mergeable).toEqual(["open", "claimed"]);
  });

  it("picks the nearest of several eligible spots", () => {
    const candidates = [
      spot({ id: "far", distanceM: 40 }),
      spot({ id: "closed", distanceM: 1, status: "cleaned" }),
      spot({ id: "near", distanceM: 12 }),
    ];
    expect(selectDedupTarget(candidates, ["plastic_bag"], 50)?.id).toBe("near");
  });

  it("breaks equal-distance ties by id, whatever the input order", () => {
    const a = spot({ id: "a", distanceM: 20 });
    const b = spot({ id: "b", distanceM: 20 });
    expect(selectDedupTarget([b, a], ["plastic_bag"], 50)?.id).toBe("a");
    expect(selectDedupTarget([a, b], ["plastic_bag"], 50)?.id).toBe("a");
  });

  it("does not merge a report with no waste types", () => {
    expect(selectDedupTarget([spot({})], [], 50)).toBeNull();
  });

  it("ignores invalid distances", () => {
    expect(selectDedupTarget([spot({ distanceM: Number.NaN }), spot({ distanceM: -1 })], ["plastic_bag"], 50)).toBeNull();
  });
});

describe("mergeWasteTypes", () => {
  it("returns the union in schema order without duplicates", () => {
    expect(mergeWasteTypes(["food_waste", "plastic_bag"], ["plastic_bag", "hazardous"])).toEqual([
      "plastic_bag",
      "food_waste",
      "hazardous",
    ]);
  });

  it("handles empty inputs", () => {
    expect(mergeWasteTypes([], [])).toEqual([]);
    expect(mergeWasteTypes([], ["glass"])).toEqual(["glass"]);
  });
});
