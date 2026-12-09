import { describe, expect, it } from "vitest";
import { computeAiTrust, isRealModel, shareOrNull, TRUST_MIN_SAMPLE, type LabelRow } from "@/lib/ai-trust/aggregate";
import { DEMO_AI_MODEL } from "@/lib/demo/plan";

const label = (ai: readonly string[], human: readonly string[], amounts: readonly [string, string] = ["small", "small"]): LabelRow => ({
  aiLabels: { waste_present: ai.length > 0, waste_types: ai, amount: amounts[0] },
  humanLabels: { waste_present: human.length > 0, waste_types: human, amount: amounts[1] },
});

describe("AI trust summary", () => {
  it("is empty, not zero-percent, when there are no real rows", () => {
    const trust = computeAiTrust([], [], []);
    expect(trust.photos).toEqual({ count: 0, medianSeconds: null, confidence: { low: 0, medium: 0, high: 0 }, flagged: 0 });
    expect(trust.confirmations.count).toBe(0);
    expect(trust.cleanups.count).toBe(0);
    expect(shareOrNull(trust.confirmations.acceptedUnchanged, trust.confirmations.count)).toBeNull();
  });

  it("never treats seeded sample answers or the demo mock as a real model", () => {
    expect(isRealModel(DEMO_AI_MODEL)).toBe(false);
    expect(isRealModel("mock")).toBe(false);
    expect(isRealModel("gpt-5.5-mini")).toBe(true);
  });

  it("counts photos by confidence, flags unusable ones and takes the median time", () => {
    const trust = computeAiTrust(
      [
        { latencyMs: 4000, output: { plausibility: "ok", confidence: "high" } },
        { latencyMs: 6000, output: { plausibility: "too_blurry", confidence: "low" } },
        { latencyMs: 9000, output: { plausibility: "ok", confidence: "medium" } },
        { latencyMs: null, output: { not: "a vision answer" } },
      ],
      [],
      [],
    );
    expect(trust.photos).toEqual({ count: 3, medianSeconds: 6, confidence: { low: 1, medium: 1, high: 1 }, flagged: 1 });
  });

  it("separates kept, removed and added types and lists repeated swaps", () => {
    const rows: LabelRow[] = [
      ...Array.from({ length: 4 }, () => label(["plastic_bag"], ["plastic_bag"])),
      label(["plastic_bag"], ["rope_or_net"]),
      label(["plastic_bag"], ["rope_or_net"]),
      label(["food_waste"], ["food_waste", "plastic_bag"], ["small", "medium"]),
    ];
    const { confirmations } = computeAiTrust([], rows, []);
    expect(confirmations.count).toBe(7);
    expect(confirmations.acceptedUnchanged).toBe(4);
    expect(confirmations.wastePresentAgreed).toBe(7);
    expect(confirmations.amountCompared).toBe(7);
    expect(confirmations.amountAgreed).toBe(6);
    expect(confirmations.types).toEqual([{ type: "plastic_bag", kept: 4, removed: 2, added: 1 }]);
    expect(confirmations.corrections).toEqual([{ from: "plastic_bag", to: "rope_or_net", count: 2 }]);
  });

  it("skips malformed label rows instead of counting them", () => {
    const { confirmations } = computeAiTrust([], [{ aiLabels: null, humanLabels: {} }, label([], [])], []);
    expect(confirmations.count).toBe(1);
    expect(confirmations.acceptedUnchanged).toBe(1);
  });

  it("counts only decided clean-ups and how often people agreed with the AI", () => {
    const { cleanups } = computeAiTrust(
      [],
      [],
      [
        { aiVerdict: "cleaned", humanVerdict: "confirmed" },
        { aiVerdict: "partial", humanVerdict: "disagreed" },
        { aiVerdict: "not_cleaned", humanVerdict: "confirmed" },
        { aiVerdict: "cleaned", humanVerdict: null },
        { aiVerdict: "unknown", humanVerdict: "confirmed" },
      ],
    );
    expect(cleanups).toEqual({ count: 3, agreed: 2, byVerdict: { cleaned: 1, partial: 1, not_cleaned: 1 } });
  });

  it("shows a share only from the minimum sample upwards", () => {
    expect(shareOrNull(5, TRUST_MIN_SAMPLE - 1)).toBeNull();
    expect(shareOrNull(7, TRUST_MIN_SAMPLE)).toBe(70);
  });

  it("never rounds to 0% or 100% unless it is none or all", () => {
    expect(shareOrNull(199, 200)).toBe(99);
    expect(shareOrNull(1, 400)).toBe(1);
    expect(shareOrNull(0, 400)).toBe(0);
    expect(shareOrNull(400, 400)).toBe(100);
  });

  it("treats clearing the amount as a change", () => {
    const cleared: LabelRow = {
      aiLabels: { waste_present: true, waste_types: ["plastic_bag"], amount: "small" },
      humanLabels: { waste_present: true, waste_types: ["plastic_bag"], amount: null },
    };
    const { confirmations } = computeAiTrust([], [cleared], []);
    expect(confirmations.acceptedUnchanged).toBe(0);
    expect(confirmations.amountCompared).toBe(0);
  });

  it("counts a correction only for a clean one-for-one swap", () => {
    const rows = Array.from({ length: 3 }, () => label(["plastic_bag", "plastic_bottle"], ["rope_or_net", "food_waste"]));
    const { confirmations } = computeAiTrust([], rows, []);
    expect(confirmations.count).toBe(3);
    expect(confirmations.corrections).toEqual([]);
  });
});
