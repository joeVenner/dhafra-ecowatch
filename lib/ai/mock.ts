import type { AiClient, AiResult } from "./client";
import type { AskQuery, VerifyAnalysis, VisionAnalysis, VoiceSlots } from "./schemas";

/**
 * Deterministic stand-in for the AI provider, used when DEMO_MODE=true and in
 * end-to-end tests. Its outputs are clearly fake and never reach real users.
 */

const MOCK_META = { model: "mock", latencyMs: 0, inputTokens: null, outputTokens: null } as const;

function result<T>(output: T): AiResult<T> {
  return { output, meta: MOCK_META };
}

export const MOCK_VISION: VisionAnalysis = {
  waste_present: true,
  plausibility: "ok",
  waste_types: ["plastic_bag", "food_waste"],
  hazard_detail: "none",
  amount: "small",
  animal_risk: "high",
  scene: "campsite",
  lighting: "day",
  boxes: [{ label: "plastic bag", x: 0.3, y: 0.4, w: 0.2, h: 0.2 }],
  confidence: "high",
  title_en: "Plastic bags at a camp (demo)",
  title_ar: "أكياس بلاستيكية في مخيم (تجريبي)",
  reason_en: "Demo mode: this is a fixed example answer, not a real analysis.",
  reason_ar: "الوضع التجريبي: هذه إجابة ثابتة للعرض وليست تحليلاً حقيقياً.",
};

/** The verify mock returns "partial" for the first call on a spot, then "cleaned". */
export function createMockAiClient(): AiClient {
  const verifyCallsBySpotKey = new Map<string, number>();

  return {
    analysePhoto: async () => result(MOCK_VISION),
    verifyCleanup: async ({ spotWasteTypes }) => {
      const key = spotWasteTypes.join(",");
      const calls = (verifyCallsBySpotKey.get(key) ?? 0) + 1;
      verifyCallsBySpotKey.set(key, calls);
      const isFirstAttempt = calls === 1;
      const output: VerifyAnalysis = isFirstAttempt
        ? {
            verdict: "partial",
            same_location_likely: true,
            remaining: [{ label: "plastic bag", x: 0.6, y: 0.5, w: 0.15, h: 0.15 }],
            confidence: "high",
            reason_en: "Demo mode: one plastic bag is still visible.",
            reason_ar: "الوضع التجريبي: ما زال كيس بلاستيكي واحد ظاهراً.",
          }
        : {
            verdict: "cleaned",
            same_location_likely: true,
            remaining: [],
            confidence: "high",
            reason_en: "Demo mode: no waste is visible.",
            reason_ar: "الوضع التجريبي: لا توجد نفايات ظاهرة.",
          };
      return result(output);
    },
    transcribe: async () => result({ text: "There are bags near the camels.", language: "en" }),
    // Keyword matching stands in for the model, so tests get a predictable query.
    parseAskQuestion: async ({ question }) => {
      const text = question.toLowerCase();
      const intent: AskQuery["intent"] = /clean|نظف/.test(text)
        ? "spots_cleaned"
        : /open|waiting|مفتوح/.test(text)
          ? "spots_open"
          : /type|kind|waste|common|نوع|شيوع/.test(text)
            ? "waste_mix"
            : /\bdays?\b|أيام/.test(text)
              ? "busiest_days"
              : /hotspot|بؤر/.test(text)
                ? "hotspots"
                : /how many|كم/.test(text)
                  ? "spots_reported"
                  : "unsupported";
      const periodDays = /week|أسبوع/.test(text) ? 7 : /month|شهر/.test(text) ? 30 : /today|اليوم/.test(text) ? 1 : null;
      return result({ intent, period_days: periodDays, waste_type: /bag|كيس/.test(text) ? "plastic_bag" : null, animal_risk: null });
    },
    // Always the first (least busy) worker, so tests know what to expect.
    suggestAssignee: async () =>
      result({
        worker: "W1",
        reason_en: "Sample suggestion (demo mode): this worker has the fewest spots right now.",
        reason_ar: "اقتراح تجريبي (وضع العرض): لدى هذا العامل أقل عدد من المواقع الآن.",
      }),
    draftPrevention: async () =>
      result({
        sign_en: "Sample sign (demo mode): please take your rubbish home. Plastic kills camels.",
        sign_ar: "لافتة تجريبية (وضع العرض): خذوا نفاياتكم معكم من فضلكم. البلاستيك يقتل الإبل.",
        post_en: "Sample message (demo mode): litter keeps returning here. Take every bag home.",
        post_ar: "رسالة تجريبية (وضع العرض): تعود النفايات إلى هنا. خذوا كل كيس معكم.",
        why_en: "Sample reason (demo mode).",
        why_ar: "سبب تجريبي (وضع العرض).",
      }),
    writeMissionBriefing: async ({ factsJson }) => {
      // Built from the facts so tests can check the briefing matches the plan it describes.
      const stops = (JSON.parse(factsJson) as { stops?: readonly unknown[] }).stops?.length ?? 0;
      return result({
        summary_en: `Sample briefing (demo mode). Stops: ${stops}, most urgent first.`,
        summary_ar: `ملخص تجريبي (وضع العرض). عدد المواقع: ${stops}، الأكثر إلحاحاً أولاً.`,
        stop_notes: stops > 0 ? [{ stop: 1, en: "Sample note for the first stop.", ar: "ملاحظة تجريبية للموقع الأول." }] : [],
      });
    },
    extractVoiceSlots: async (): Promise<AiResult<VoiceSlots>> =>
      result({
        still_there: true,
        animals_nearby: true,
        how_long: "today",
        extra_notes: "",
        text_en: "There are bags near the camels.",
        text_ar: "توجد أكياس قرب الإبل.",
      }),
  };
}
