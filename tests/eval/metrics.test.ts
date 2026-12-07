import { describe, expect, it } from "vitest";
import { accuracy, binaryMetrics, cohensKappa, mean, multiLabelMetrics, percentile } from "@/lib/eval/metrics";

describe("binaryMetrics", () => {
  it("computes accuracy, precision and recall", () => {
    const metrics = binaryMetrics([
      { expected: true, predicted: true },
      { expected: true, predicted: false },
      { expected: false, predicted: true },
      { expected: false, predicted: false },
      { expected: true, predicted: true },
    ]);
    expect(metrics).toEqual({ n: 5, accuracy: 0.6, precision: 2 / 3, recall: 2 / 3 });
  });
  it("returns nulls without data", () => {
    expect(binaryMetrics([])).toEqual({ n: 0, accuracy: null, precision: null, recall: null });
  });
});

describe("multiLabelMetrics", () => {
  it("scores each class and averages F1", () => {
    const { perClass, macroF1 } = multiLabelMetrics([
      { expected: ["glass", "plastic_bag"], predicted: ["plastic_bag"] },
      { expected: ["plastic_bag"], predicted: ["plastic_bag", "metal_can"] },
    ]);
    expect(perClass.plastic_bag).toEqual({ support: 2, precision: 1, recall: 1, f1: 1 });
    expect(perClass.glass).toMatchObject({ support: 1, precision: null, recall: 0, f1: 0 });
    expect(perClass.metal_can).toMatchObject({ support: 0, precision: 0, recall: null, f1: 0 });
    expect(macroF1).toBeCloseTo(1 / 3);
  });
  it("is null with no classes", () => {
    expect(multiLabelMetrics([{ expected: [], predicted: [] }]).macroF1).toBeNull();
  });
});

describe("accuracy, mean and percentile", () => {
  it("work on small lists", () => {
    expect(accuracy([{ expected: "a", predicted: "a" }, { expected: "a", predicted: "b" }])).toBe(0.5);
    expect(mean([1, 2, 3])).toBe(2);
    expect(percentile([5, 1, 4, 2, 3], 95)).toBe(5);
    expect(percentile([5, 1, 4, 2, 3], 50)).toBe(3);
    expect(percentile([], 95)).toBeNull();
  });
});

describe("cohensKappa", () => {
  it("matches a worked example", () => {
    // 50 items: both yes 20, both no 15, a yes/b no 5, a no/b yes 10 → po 0.7, pe 0.5, kappa 0.4.
    const pairs = [
      ...Array.from({ length: 20 }, () => ({ a: true, b: true })),
      ...Array.from({ length: 15 }, () => ({ a: false, b: false })),
      ...Array.from({ length: 5 }, () => ({ a: true, b: false })),
      ...Array.from({ length: 10 }, () => ({ a: false, b: true })),
    ];
    const result = cohensKappa(pairs);
    expect(result.agreement).toBeCloseTo(0.7);
    expect(result.kappa).toBeCloseTo(0.4);
  });
  it("handles empty and single-category cases", () => {
    expect(cohensKappa([])).toEqual({ agreement: null, kappa: null });
    expect(cohensKappa([{ a: "x", b: "x" }, { a: "x", b: "x" }])).toEqual({ agreement: 1, kappa: 1 });
  });
});
