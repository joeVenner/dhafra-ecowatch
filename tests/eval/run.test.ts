import { describe, expect, it } from "vitest";
import type { AiClient } from "@/lib/ai/client";
import { createMockAiClient } from "@/lib/ai/mock";
import { datasetSchema, type EvalDataset } from "@/lib/eval/labels";
import { renderResultsMarkdown } from "@/lib/eval/report";
import { runEval } from "@/lib/eval/run";

// The mock always answers: waste present, plastic bags + food waste, small, high animal risk.
const base = {
  plausibility: "ok",
  amount: "small",
  animal_risk: "high",
  scene: "campsite",
  lighting: "day",
  expected_min_priority: "high",
  labeller: "A",
} as const;

const dataset: EvalDataset = datasetSchema.parse({
  images: [
    { ...base, file: "images/own/a.jpg", source: "own", waste_present: true, waste_types: ["plastic_bag", "food_waste"] },
    {
      ...base,
      file: "images/public/b.jpg",
      source: "public",
      waste_present: true,
      waste_types: ["glass"],
      amount: "medium",
      second_label: { labeller: "B", waste_present: true, main_type: "glass" },
    },
    {
      ...base,
      file: "images/generated/c.jpg",
      source: "generated",
      waste_present: false,
      plausibility: "not_waste",
      waste_types: [],
      amount: "none",
      animal_risk: "low",
      lighting: "night",
      expected_min_priority: "low",
    },
  ],
  pairs: [
    { pair_id: "p1", source: "generated", before: "pairs/p1/before.jpg", after: "pairs/p1/after.jpg", spot_waste_types: ["plastic_bag"], expected_verdict: "partial", same_location: true, labeller: "A" },
    { pair_id: "p2", source: "generated", before: "pairs/p2/before.jpg", after: "pairs/p2/after.jpg", spot_waste_types: ["plastic_bag"], expected_verdict: "partial", same_location: true, labeller: "A" },
  ],
});

const readFile = async () => new Uint8Array([0xff, 0xd8, 0xff]);

describe("runEval with the mock AI", () => {
  it("computes the spec metrics by group", async () => {
    const { results } = await runEval(dataset, { client: createMockAiClient(), readFile, pricePerMTok: { input: 1, output: 2 } });

    expect(results.overall.images).toBe(3);
    expect(results.overall.wastePresent).toMatchObject({ n: 3, accuracy: 2 / 3, precision: 2 / 3, recall: 1 });
    expect(results.overall.amountAccuracy).toBe(0.5);
    expect(results.overall.urgentItems).toBe(2);
    expect(results.overall.urgentRecall).toBe(1);
    expect(results.overall.implausibleItems).toBe(1);
    expect(results.overall.implausibleFlagged).toBe(0);
    expect(results.overall.wasteTypes.perClass.plastic_bag).toMatchObject({ precision: 0.5, recall: 1 });

    // Headline group excludes generated images.
    expect(results.real.images).toBe(2);
    expect(results.bySource.generated.images).toBe(1);
    expect(results.byLighting.night.images).toBe(1);

    // Mock verify answers "partial" first, then "cleaned".
    expect(results.pairs).toEqual({ n: 2, failed: 0, verdictAccuracy: 0.5, sameLocationAccuracy: 1 });
    expect(results.agreement.n).toBe(1);
    expect(results.agreement.wastePresent.agreement).toBe(1);
    expect(results.latencyMs.calls).toBe(5);
    expect(results.costUsd).not.toBeNull();
  });

  it("records failures without stopping the run", async () => {
    const mock = createMockAiClient();
    const failing: AiClient = { ...mock, analysePhoto: async () => Promise.reject(new Error("provider down")) };
    const { results, images } = await runEval({ images: dataset.images.slice(0, 1), pairs: [] }, { client: failing, readFile });
    expect(results.overall).toMatchObject({ images: 1, failed: 1 });
    expect(results.overall.wastePresent.accuracy).toBeNull();
    expect(images[0].error).toContain("provider down");
    expect(results.costUsd).toBeNull();
  });

  it("renders a results page that marks demo runs", async () => {
    const { results } = await runEval(dataset, { client: createMockAiClient(), readFile });
    const markdown = renderResultsMarkdown(results, { date: "2026-12-08T00:00:00Z", promptVersion: "test", isDemo: true });
    expect(markdown).toContain("Demo run with the mock AI");
    expect(markdown).toContain("| **Real (headline)** | 2 |");
    expect(markdown).toContain("Verdict accuracy: 50.0 %");
  });
});

describe("datasetSchema", () => {
  it("rejects paths that leave eval/ and unknown fields", () => {
    const image = dataset.images[0];
    expect(datasetSchema.safeParse({ images: [{ ...image, file: "../secrets.jpg" }] }).success).toBe(false);
    expect(datasetSchema.safeParse({ images: [{ ...image, file: "/etc/passwd.jpg" }] }).success).toBe(false);
    expect(datasetSchema.safeParse({ images: [{ ...image, extra: 1 }] }).success).toBe(false);
  });
});
