import type { Box } from "@/lib/ai/schemas";
import type { Amount, AnimalRisk, Confidence, WasteType } from "@/lib/rules/types";

/**
 * A real answer from the production vision model, shown on the landing page. Recorded on
 * 9 Dec 2026 by sending /illustrations/ai-example.jpg (a generated example photo, not a
 * real report) through the same call every report uses. Copied verbatim, boxes included:
 * they are the model's own, imperfect placement. Do not edit the values by hand.
 */
export const AI_EXAMPLE = {
  model: "gpt-5.4-mini",
  recordedOn: "2026-12-09",
  photo: "/illustrations/ai-example.jpg",
  wasteTypes: ["rope_or_net"] as readonly WasteType[],
  amount: "small" as Amount,
  animalRisk: "high" as AnimalRisk,
  confidence: "high" as Confidence,
  boxes: [
    { label: "rope", x: 0, y: 0.54, w: 0.52, h: 0.31 },
    { label: "net", x: 0.5, y: 0.43, w: 0.47, h: 0.28 },
  ] as readonly Box[],
  title: { en: "Rope and net waste", ar: "مخلفات حبل وشبكة" },
  reason: {
    en: "Waste found: blue rope and green netting are visible on the sand near the bush.",
    ar: "تم العثور على نفايات: يظهر حبل أزرق وشبكة خضراء على الرمال قرب الشجيرة.",
  },
} as const;
