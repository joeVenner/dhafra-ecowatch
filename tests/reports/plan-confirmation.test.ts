import { describe, expect, it } from "vitest";
import { MOCK_VISION } from "@/lib/ai/mock";
import type { VisionAnalysis } from "@/lib/ai/schemas";
import { labelsAgree, planConfirmation, type NearbySpot } from "@/lib/reports/plan-confirmation";

const ai: VisionAnalysis = { ...MOCK_VISION, waste_types: ["plastic_bag"], amount: "small", animal_risk: "high", scene: "campsite" };
const human = { wastePresent: true, wasteTypes: ["plastic_bag"] as const, amount: "small" as const };

const nearby = (overrides: Partial<NearbySpot>): NearbySpot => ({
  id: "spot-1",
  status: "open",
  wasteTypes: ["plastic_bag"],
  amount: "medium",
  animalRisk: "medium",
  scene: "desert_open",
  reportCount: 2,
  distanceM: 20,
  ...overrides,
});

describe("labelsAgree", () => {
  it("agrees when presence and type sets match, ignoring order and amount", () => {
    expect(labelsAgree({ ...ai, waste_types: ["food_waste", "plastic_bag"] }, { ...human, wasteTypes: ["plastic_bag", "food_waste"], amount: "large" })).toBe(true);
  });

  it("disagrees on a corrected type or presence", () => {
    expect(labelsAgree(ai, { ...human, wasteTypes: ["glass"] })).toBe(false);
    expect(labelsAgree(ai, { ...human, wastePresent: false, wasteTypes: [] })).toBe(false);
  });
});

describe("planConfirmation", () => {
  it("creates no spot when the reporter says there is no waste", () => {
    const plan = planConfirmation({ ai, human: { wastePresent: false, wasteTypes: [], amount: "none" }, nearby: [], dedupRadiusM: 50, animalsNearby: null });
    expect(plan).toEqual({ kind: "no_spot", agreed: false });
  });

  it("creates a spot with the human labels when nothing is nearby", () => {
    const plan = planConfirmation({ ai, human, nearby: [], dedupRadiusM: 50, animalsNearby: null });
    expect(plan.kind).toBe("create");
    if (plan.kind === "create") {
      expect(plan.spot.reportCount).toBe(1);
      expect(plan.spot.priority.level).toBe("high");
      expect(plan.spot.priority.score).toBe(60);
      expect(plan.agreed).toBe(true);
    }
  });

  it("uses the human correction, not the AI, for types and amount", () => {
    const plan = planConfirmation({ ai, human: { wastePresent: true, wasteTypes: ["hazardous"], amount: "large" }, nearby: [], dedupRadiusM: 50, animalsNearby: null });
    expect(plan.kind).toBe("create");
    if (plan.kind === "create") {
      expect(plan.spot.wasteTypes).toEqual(["hazardous"]);
      expect(plan.spot.amount).toBe("large");
      expect(plan.spot.isHazard).toBe(true);
      expect(plan.spot.priority.level).toBe("critical");
    }
  });

  it("merges into a nearby open spot and only raises its description", () => {
    const plan = planConfirmation({ ai, human: { ...human, wasteTypes: ["plastic_bag", "food_waste"] }, nearby: [nearby({})], dedupRadiusM: 50, animalsNearby: null });
    expect(plan.kind).toBe("merge");
    if (plan.kind === "merge") {
      expect(plan.spotId).toBe("spot-1");
      expect(plan.spot.reportCount).toBe(3);
      expect(plan.spot.wasteTypes).toEqual(["plastic_bag", "food_waste"]);
      expect(plan.spot.amount).toBe("medium");
      expect(plan.spot.animalRisk).toBe("high");
      expect(plan.spot.scene).toBe("desert_open");
      expect(plan.spot.priority.score).toBe(66);
    }
  });

  it("creates a new spot when the nearby spot shares no type", () => {
    const plan = planConfirmation({ ai, human, nearby: [nearby({ wasteTypes: ["glass"] })], dedupRadiusM: 50, animalsNearby: null });
    expect(plan.kind).toBe("create");
  });

  it("falls back to the AI scene when the existing spot has none", () => {
    const plan = planConfirmation({ ai, human, nearby: [nearby({ scene: null, amount: null, animalRisk: null })], dedupRadiusM: 50, animalsNearby: null });
    expect(plan.kind).toBe("merge");
    if (plan.kind === "merge") {
      expect(plan.spot.scene).toBe("campsite");
      expect(plan.spot.amount).toBe("small");
      expect(plan.spot.animalRisk).toBe("high");
    }
  });

  it("flags for review when the AI judged the photo implausible", () => {
    const plan = planConfirmation({ ai: { ...ai, plausibility: "not_waste", waste_present: false }, human, nearby: [], dedupRadiusM: 50, animalsNearby: null });
    expect(plan.kind).toBe("create");
    if (plan.kind === "create") {
      expect(plan.spot.priority.needsReview).toBe(true);
      expect(plan.spot.priority.level).toBe("low");
      expect(plan.agreed).toBe(false);
    }
  });
});
