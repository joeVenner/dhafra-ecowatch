import { describe, expect, it } from "vitest";
import { createMockAiClient, MOCK_VISION } from "@/lib/ai/mock";
import {
  VERIFY_JSON_SCHEMA,
  VISION_JSON_SCHEMA,
  VOICE_SLOTS_JSON_SCHEMA,
  verifyAnalysisSchema,
  visionAnalysisSchema,
} from "@/lib/ai/schemas";

describe("strict JSON schemas", () => {
  it.each([
    ["vision", VISION_JSON_SCHEMA],
    ["verify", VERIFY_JSON_SCHEMA],
    ["voice slots", VOICE_SLOTS_JSON_SCHEMA],
  ])("%s lists every property as required and forbids extras", (_name, schema) => {
    const properties = Object.keys(schema.properties as Record<string, unknown>).sort();
    expect([...(schema.required as string[])].sort()).toEqual(properties);
    expect(schema.additionalProperties).toBe(false);
  });
});

describe("visionAnalysisSchema", () => {
  it("accepts a valid analysis", () => {
    expect(visionAnalysisSchema.safeParse(MOCK_VISION).success).toBe(true);
  });

  it("rejects unknown waste types and extra fields", () => {
    expect(visionAnalysisSchema.safeParse({ ...MOCK_VISION, waste_types: ["tyre"] }).success).toBe(false);
    expect(visionAnalysisSchema.safeParse({ ...MOCK_VISION, plate_number: "X" }).success).toBe(false);
  });

  it("rejects missing fields", () => {
    const { reason_ar: _omitted, ...withoutArabic } = MOCK_VISION;
    void _omitted;
    expect(visionAnalysisSchema.safeParse(withoutArabic).success).toBe(false);
  });

  it("clamps box coordinates to 0..1 and removes duplicate types", () => {
    const parsed = visionAnalysisSchema.parse({
      ...MOCK_VISION,
      waste_types: ["plastic_bag", "plastic_bag"],
      boxes: [{ label: "bag", x: -0.01, y: 0.5, w: 1.2, h: 0.1 }],
    });
    expect(parsed.waste_types).toEqual(["plastic_bag"]);
    expect(parsed.boxes[0]).toEqual({ label: "bag", x: 0, y: 0.5, w: 1, h: 0.1 });
  });

  it("rejects over-long reasons", () => {
    expect(visionAnalysisSchema.safeParse({ ...MOCK_VISION, reason_en: "x".repeat(401) }).success).toBe(false);
  });
});

describe("mock AI client", () => {
  it("returns partial first, then cleaned, for the same spot", async () => {
    const client = createMockAiClient();
    const input = { beforeJpeg: new Uint8Array(), afterJpeg: new Uint8Array(), spotWasteTypes: ["plastic_bag"] };
    const first = await client.verifyCleanup(input);
    const second = await client.verifyCleanup(input);
    expect(verifyAnalysisSchema.parse(first.output).verdict).toBe("partial");
    expect(second.output.verdict).toBe("cleaned");
  });
});
