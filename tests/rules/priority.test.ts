import { describe, expect, it } from "vitest";
import { computePriority, levelRank, priorityScore, type PriorityInput } from "@/lib/rules/priority";
import { ANIMAL_RISKS, AMOUNTS, SCENES, WASTE_TYPES } from "@/lib/rules/types";

const base: PriorityInput = {
  wastePresent: true,
  plausibility: "ok",
  wasteTypes: ["food_waste"],
  amount: "small",
  animalRisk: "medium",
  scene: "roadside",
  animalsNearby: null,
  reportCount: 1,
};

function codes(input: PriorityInput): readonly string[] {
  return computePriority(input).reasons.map((r) => r.code);
}

describe("computePriority", () => {
  it("starts from the AI animal risk when no floor applies", () => {
    for (const risk of ANIMAL_RISKS) {
      const result = computePriority({ ...base, animalRisk: risk });
      expect(result.level).toBe(risk);
      expect(result.needsReview).toBe(false);
      expect(codes({ ...base, animalRisk: risk })).toEqual(["ai_animal_risk"]);
    }
  });

  it("makes hazardous waste critical", () => {
    const result = computePriority({ ...base, wasteTypes: ["hazardous"], animalRisk: "low" });
    expect(result.level).toBe("critical");
    expect(codes({ ...base, wasteTypes: ["hazardous"] })).toContain("hazardous");
  });

  it.each(["desert_open", "campsite", "farm"] as const)("raises plastic bags in %s to high", (scene) => {
    const result = computePriority({ ...base, wasteTypes: ["plastic_bag"], scene, animalRisk: "low" });
    expect(result.level).toBe("high");
  });

  it("raises rope or net in grazing areas to high", () => {
    const result = computePriority({ ...base, wasteTypes: ["rope_or_net"], scene: "desert_open", animalRisk: "low" });
    expect(result.level).toBe("high");
  });

  it.each(["beach", "roadside", "urban", "unknown"] as const)("does not apply the grazing floor in %s", (scene) => {
    const result = computePriority({ ...base, wasteTypes: ["plastic_bag"], scene, animalRisk: "low" });
    expect(result.level).toBe("low");
  });

  it("raises a large amount to at least medium", () => {
    expect(computePriority({ ...base, amount: "large", animalRisk: "low" }).level).toBe("medium");
    expect(computePriority({ ...base, amount: "large", animalRisk: "high" }).level).toBe("high");
  });

  it("escalates to critical when animals are nearby and the level is already high", () => {
    const input: PriorityInput = {
      ...base,
      wasteTypes: ["plastic_bag"],
      scene: "campsite",
      animalRisk: "low",
      animalsNearby: true,
    };
    expect(computePriority(input).level).toBe("critical");
    expect(codes(input)).toContain("animals_nearby");
  });

  it("escalates an AI high risk to critical when animals are nearby", () => {
    expect(computePriority({ ...base, animalRisk: "high", animalsNearby: true }).level).toBe("critical");
  });

  it("does not escalate for animals nearby below high", () => {
    const result = computePriority({ ...base, animalRisk: "medium", animalsNearby: true });
    expect(result.level).toBe("medium");
    expect(result.reasons.map((r) => r.code)).not.toContain("animals_nearby");
  });

  it("caps implausible or empty photos at low and flags them for review", () => {
    const notWaste = computePriority({ ...base, plausibility: "not_waste", animalRisk: "high", wasteTypes: ["hazardous"] });
    expect(notWaste).toMatchObject({ level: "low", needsReview: true });
    expect(notWaste.reasons.map((r) => r.code)).toEqual(["needs_review"]);

    const noWaste = computePriority({ ...base, wastePresent: false, animalRisk: "high" });
    expect(noWaste).toMatchObject({ level: "low", needsReview: true });

    for (const plausibility of ["screen_or_print", "too_blurry"] as const) {
      expect(computePriority({ ...base, plausibility }).needsReview).toBe(true);
    }
  });

  it("never lowers the AI level for any plausible input", () => {
    for (const risk of ANIMAL_RISKS) {
      for (const amount of AMOUNTS) {
        for (const scene of SCENES) {
          for (const type of WASTE_TYPES) {
            for (const animalsNearby of [true, false, null]) {
              const result = computePriority({ ...base, animalRisk: risk, amount, scene, wasteTypes: [type], animalsNearby });
              expect(levelRank(result.level)).toBeGreaterThanOrEqual(levelRank(risk));
            }
          }
        }
      }
    }
  });

  it("gives every reason an English and Arabic text", () => {
    const input: PriorityInput = {
      ...base,
      wasteTypes: ["hazardous", "plastic_bag"],
      scene: "campsite",
      amount: "large",
      animalsNearby: true,
    };
    const reasons = computePriority(input).reasons;
    expect(reasons.map((r) => r.code)).toEqual([
      "ai_animal_risk",
      "hazardous",
      "plastic_in_grazing_area",
      "large_amount",
      "animals_nearby",
    ]);
    for (const r of reasons) {
      expect(r.text.en.length).toBeGreaterThan(0);
      expect(r.text.ar).toMatch(/[؀-ۿ]/);
    }
  });
});

describe("priorityScore", () => {
  it("uses the level base for a single report", () => {
    expect(priorityScore("low", 1)).toBe(10);
    expect(priorityScore("medium", 1)).toBe(35);
    expect(priorityScore("high", 1)).toBe(60);
    expect(priorityScore("critical", 1)).toBe(85);
  });

  it("adds 3 per extra report, capped at 15", () => {
    expect(priorityScore("high", 2)).toBe(63);
    expect(priorityScore("high", 6)).toBe(75);
    expect(priorityScore("high", 50)).toBe(75);
    expect(priorityScore("critical", 50)).toBe(100);
  });

  it("treats zero, negative or fractional counts safely", () => {
    expect(priorityScore("low", 0)).toBe(10);
    expect(priorityScore("low", -5)).toBe(10);
    expect(priorityScore("low", 2.9)).toBe(13);
  });

  it("never returns NaN for a NaN or infinite count", () => {
    expect(priorityScore("high", Number.NaN)).toBe(60);
    expect(priorityScore("high", Number.POSITIVE_INFINITY)).toBe(60);
  });
});
