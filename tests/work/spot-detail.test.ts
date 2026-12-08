import { describe, expect, it } from "vitest";
import { DEMO_AI_MODEL } from "@/lib/demo/plan";
import { canOpenSpot, newestByKey, toAiDescription, toConfirmedLabels, toSpotCleanup, toTimeline } from "@/lib/work/spot-detail-mapping";
import { spotDetailSchema } from "@/lib/work/spot-detail";

const VISION_OUTPUT = {
  waste_present: true,
  plausibility: "ok",
  waste_types: ["plastic_bag", "rope_or_net"],
  hazard_detail: "none",
  amount: "large",
  animal_risk: "high",
  scene: "desert_open",
  lighting: "day",
  boxes: [{ label: "bag", x: 0.1, y: 0.2, w: 0.3, h: 0.2 }],
  confidence: "high",
  title_en: "Bags and rope near a shrub",
  title_ar: "أكياس وحبل قرب شجيرة",
  reason_en: "Camels graze here.",
  reason_ar: "ترعى الإبل هنا.",
};

describe("who may open a spot", () => {
  it("lets every worker open spots on the worklist", () => {
    for (const status of ["open", "claimed", "pending_review"]) {
      expect(canOpenSpot(status, "responder")).toBe(true);
    }
  });

  it("keeps closed spots for worker admins and admins", () => {
    for (const status of ["cleaned", "flagged"]) {
      expect(canOpenSpot(status, "responder")).toBe(false);
      expect(canOpenSpot(status, "supervisor")).toBe(true);
      expect(canOpenSpot(status, "admin")).toBe(true);
    }
  });

  it("never lets a reporter open one", () => {
    expect(canOpenSpot("open", "reporter")).toBe(false);
  });
});

describe("stored AI description", () => {
  it("maps a model's output in both languages", () => {
    const ai = toAiDescription("gpt-vision", VISION_OUTPUT);
    expect(ai).toMatchObject({
      source: "model",
      title: { en: "Bags and rope near a shrub", ar: "أكياس وحبل قرب شجيرة" },
      confidence: "high",
      wasteTypes: ["plastic_bag", "rope_or_net"],
      animalRisk: "high",
    });
    expect(ai?.boxes).toHaveLength(1);
  });

  it("marks seeded text as sample, never as AI output", () => {
    expect(toAiDescription(DEMO_AI_MODEL, VISION_OUTPUT)?.source).toBe("sample");
  });

  it("returns null for output that does not match the schema", () => {
    expect(toAiDescription("gpt-vision", { ...VISION_OUTPUT, confidence: "certain" })).toBeNull();
    expect(toAiDescription("gpt-vision", null)).toBeNull();
  });
});

describe("what the reporter confirmed", () => {
  it("reads the stored labels", () => {
    expect(toConfirmedLabels({ waste_present: true, waste_types: ["glass"], amount: "small" })).toEqual({
      wastePresent: true,
      wasteTypes: ["glass"],
      amount: "small",
    });
  });

  it("accepts labels without an amount and rejects malformed ones", () => {
    expect(toConfirmedLabels({ waste_present: false, waste_types: [] })?.amount).toBeNull();
    expect(toConfirmedLabels({ waste_types: "glass" })).toBeNull();
  });
});

describe("helpers", () => {
  it("keeps the newest row per key and skips rows without one", () => {
    const rows = [
      { key: "a", n: 1 },
      { key: null, n: 2 },
      { key: "a", n: 3 },
      { key: "b", n: 4 },
    ];
    const newest = newestByKey(rows, (row) => row.key);
    expect([...newest.entries()].map(([key, row]) => [key, row.n])).toEqual([
      ["a", 1],
      ["b", 4],
    ]);
  });

  it("drops history rows with unknown statuses", () => {
    expect(
      toTimeline([
        { created_at: "2026-12-08T10:00:00Z", from_status: "open", to_status: "claimed" },
        { created_at: "2026-12-08T09:00:00Z", from_status: null, to_status: "open" },
        { created_at: "2026-12-08T08:00:00Z", from_status: "open", to_status: "archived" },
      ]),
    ).toEqual([
      { at: "2026-12-08T10:00:00Z", fromStatus: "open", toStatus: "claimed" },
      { at: "2026-12-08T09:00:00Z", fromStatus: null, toStatus: "open" },
    ]);
  });

  it("keeps user ids and non-changes out of the history", () => {
    const assignee = "3f1c2b6e-0a4d-4e8f-9b7a-1c2d3e4f5a6b";
    const timeline = toTimeline([
      { created_at: "2026-12-08T11:00:00Z", from_status: `assign:${assignee}`, to_status: `assign:${assignee}` },
      { created_at: "2026-12-08T10:30:00Z", from_status: "open", to_status: `assign:${assignee}` },
      { created_at: "2026-12-08T10:15:00Z", from_status: "pending_review", to_status: "pending_review" },
      { created_at: "2026-12-08T10:00:00Z", from_status: "open", to_status: "claimed" },
    ]);
    expect(timeline).toEqual([{ at: "2026-12-08T10:00:00Z", fromStatus: "open", toStatus: "claimed" }]);
    expect(JSON.stringify(timeline)).not.toContain(assignee);
  });

  it("maps a clean-up and nulls unexpected values", () => {
    const cleanup = toSpotCleanup(
      { id: "c1", created_at: "2026-12-08T10:00:00Z", after_photo_path: "p", ai_verdict: "maybe", human_verdict: "confirmed", kg_removed: "2.5", bags_filled: 1 },
      null,
    );
    expect(cleanup).toEqual({
      id: "c1",
      createdAt: "2026-12-08T10:00:00Z",
      afterPhotoUrl: null,
      aiVerdict: null,
      humanVerdict: "confirmed",
      kgRemoved: 2.5,
      bagsFilled: 1,
    });
  });
});

describe("response schema", () => {
  it("rejects a body that carries storage paths or reporter ids", () => {
    const keys = Object.keys(spotDetailSchema.shape.reports.element.shape);
    expect(keys).not.toContain("photoPath");
    expect(keys).not.toContain("reporterId");
    expect(keys).not.toContain("lat");
  });
});
