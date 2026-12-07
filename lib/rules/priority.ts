import {
  PRIORITY_LEVELS,
  type AnimalRisk,
  type Amount,
  type BilingualText,
  type Plausibility,
  type PriorityLevel,
  type Scene,
  type WasteType,
} from "./types";

/**
 * Deterministic priority rules (spec section 8.5).
 *
 * The AI's animal_risk gives a base level. Floors can only raise it, never lower it.
 * The one exception is an implausible photo (screen, blur, not waste, or no waste
 * found): it is capped at "low" and sent to admin review, because ranking an
 * unverified report above real ones would waste a responder's trip.
 */

export interface PriorityInput {
  readonly wastePresent: boolean;
  readonly plausibility: Plausibility;
  readonly wasteTypes: readonly WasteType[];
  readonly amount: Amount;
  readonly animalRisk: AnimalRisk;
  readonly scene: Scene;
  /** From the optional voice note; null when unknown. */
  readonly animalsNearby: boolean | null;
  /** Total reports merged into the spot, including the first. */
  readonly reportCount: number;
}

export type PriorityRuleCode =
  | "ai_animal_risk"
  | "hazardous"
  | "plastic_in_grazing_area"
  | "animals_nearby"
  | "large_amount"
  | "needs_review";

export interface PriorityReason {
  readonly code: PriorityRuleCode;
  readonly level: PriorityLevel;
  readonly text: BilingualText;
}

export interface PriorityResult {
  readonly level: PriorityLevel;
  readonly score: number;
  readonly reasons: readonly PriorityReason[];
  readonly needsReview: boolean;
}

const LEVEL_BASE_SCORE: Readonly<Record<PriorityLevel, number>> = {
  low: 10,
  medium: 35,
  high: 60,
  critical: 85,
};

const LEVEL_LABEL: Readonly<Record<PriorityLevel, BilingualText>> = {
  low: { en: "Low", ar: "منخفضة" },
  medium: { en: "Medium", ar: "متوسطة" },
  high: { en: "High", ar: "عالية" },
  critical: { en: "Critical", ar: "حرجة" },
};

const POINTS_PER_EXTRA_REPORT = 3;
const MAX_EXTRA_REPORT_BONUS = 15;
const GRAZING_SCENES: ReadonlySet<Scene> = new Set(["desert_open", "campsite", "farm"]);
const SWALLOWABLE_PLASTICS: ReadonlySet<WasteType> = new Set(["plastic_bag", "rope_or_net"]);

export function levelRank(level: PriorityLevel): number {
  return PRIORITY_LEVELS.indexOf(level);
}

export function maxLevel(a: PriorityLevel, b: PriorityLevel): PriorityLevel {
  return levelRank(a) >= levelRank(b) ? a : b;
}

export function levelLabel(level: PriorityLevel): BilingualText {
  return LEVEL_LABEL[level];
}

/** Score for sorting within a level, 0 to 100. */
export function priorityScore(level: PriorityLevel, reportCount: number): number {
  // A bad count (NaN from a null column) must not produce a NaN score, which breaks sorting.
  const safeCount = Number.isFinite(reportCount) ? Math.floor(reportCount) : 1;
  const extraReports = Math.max(0, safeCount - 1);
  const bonus = Math.min(extraReports * POINTS_PER_EXTRA_REPORT, MAX_EXTRA_REPORT_BONUS);
  return Math.min(100, LEVEL_BASE_SCORE[level] + bonus);
}

function isImplausible(input: PriorityInput): boolean {
  return input.plausibility !== "ok" || !input.wastePresent;
}

function reason(code: PriorityRuleCode, level: PriorityLevel, text: BilingualText): PriorityReason {
  return { code, level, text };
}

export function computePriority(input: PriorityInput): PriorityResult {
  if (isImplausible(input)) {
    return {
      level: "low",
      score: priorityScore("low", input.reportCount),
      needsReview: true,
      reasons: [
        reason("needs_review", "low", {
          en: "Needs review: the photo may not show real waste",
          ar: "تحتاج مراجعة: قد لا تُظهر الصورة نفايات حقيقية",
        }),
      ],
    };
  }

  const baseLevel: PriorityLevel = input.animalRisk;
  const reasons: PriorityReason[] = [
    reason("ai_animal_risk", baseLevel, {
      en: `AI suggestion: ${LEVEL_LABEL[baseLevel].en.toLowerCase()} risk to animals`,
      ar: `اقتراح الذكاء الاصطناعي: خطورة ${LEVEL_LABEL[baseLevel].ar} على الحيوانات`,
    }),
  ];
  let level: PriorityLevel = baseLevel;

  const applyFloor = (code: PriorityRuleCode, floor: PriorityLevel, text: BilingualText): void => {
    reasons.push(reason(code, floor, text));
    level = maxLevel(level, floor);
  };

  if (input.wasteTypes.includes("hazardous")) {
    applyFloor("hazardous", "critical", {
      en: "Hazardous waste: keep people and animals away",
      ar: "نفايات خطرة: أبعدوا الناس والحيوانات",
    });
  }

  const hasSwallowablePlastic = input.wasteTypes.some((type) => SWALLOWABLE_PLASTICS.has(type));
  if (hasSwallowablePlastic && GRAZING_SCENES.has(input.scene)) {
    applyFloor("plastic_in_grazing_area", "high", {
      en: "Plastic bags or rope where camels graze",
      ar: "أكياس بلاستيكية أو حبال في مناطق رعي الإبل",
    });
  }

  if (input.amount === "large") {
    applyFloor("large_amount", "medium", {
      en: "Large amount of waste",
      ar: "كمية كبيرة من النفايات",
    });
  }

  // Applied last on purpose: it escalates only when the other rules already reached "high".
  if (input.animalsNearby === true && levelRank(level) >= levelRank("high")) {
    applyFloor("animals_nearby", "critical", {
      en: "Animals reported nearby",
      ar: "تم الإبلاغ عن حيوانات قريبة",
    });
  }

  return {
    level,
    score: priorityScore(level, input.reportCount),
    needsReview: false,
    reasons,
  };
}
