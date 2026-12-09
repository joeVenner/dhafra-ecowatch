import type { WasteType } from "@/lib/rules/types";

/** One line in both languages. */
export interface Bilingual {
  readonly en: string;
  readonly ar: string;
}

/**
 * Fixed, reviewed safety steps and kit for a clean-up run. Written by people and never by the
 * model: safety advice must not depend on what an AI happens to say. General guidance only;
 * the crew's own organisation rules come first.
 */
export const BASE_KIT: readonly Bilingual[] = [
  { en: "Work gloves for everyone", ar: "قفازات عمل لكل فرد" },
  { en: "Drinking water and shade for the whole run", ar: "ماء للشرب وظل طوال الجولة" },
  { en: "A charged phone with this app", ar: "هاتف مشحون عليه هذا التطبيق" },
];

export const KIT_BY_TYPE: Readonly<Partial<Record<WasteType, Bilingual>>> = {
  glass: { en: "Thick, cut-resistant gloves and a rigid box for broken glass", ar: "قفازات سميكة مقاومة للقطع وصندوق صلب للزجاج المكسور" },
  rope_or_net: { en: "A cutter for rope and net tangled in shrubs", ar: "أداة قطع للحبال والشباك العالقة في الشجيرات" },
  construction_debris: { en: "A vehicle or wheelbarrow for heavy debris", ar: "مركبة أو عربة يد للمخلفات الثقيلة" },
  food_waste: { en: "Strong bags that do not leak, for food waste", ar: "أكياس متينة مانعة للتسرّب لمخلفات الطعام" },
  metal_can: { en: "Thick gloves: cans can have sharp edges", ar: "قفازات سميكة: قد تكون حواف العلب حادة" },
};

/** A large amount ("5+ bags") may not fit in a car boot. */
export const LARGE_LOAD_KIT: Bilingual = { en: "A pick-up or trailer for large amounts", ar: "مركبة نقل أو مقطورة للكميات الكبيرة" };

export const HAZARD_STEPS: readonly Bilingual[] = [
  { en: "Do not touch needles, chemicals, gas canisters or batteries. Keep people and animals away.", ar: "لا تلمسوا الإبر أو المواد الكيميائية أو أسطوانات الغاز أو البطاريات. أبعدوا الناس والحيوانات." },
  { en: "Photograph it from a safe distance and tell your supervisor, so the specialist team can deal with it.", ar: "صوّروها من مسافة آمنة وأبلغوا المشرف ليتولاها الفريق المختص." },
];

/** Shown on every run, hazard or not: heat, vehicles and animals are risks everywhere. */
export const GENERAL_STEPS: readonly Bilingual[] = [
  // UAE emergency numbers: 999 police, 997 civil defence (fire), 998 ambulance.
  { en: "In an emergency call 999; for fire 997, for an ambulance 998.", ar: "في حالة الطوارئ اتصلوا بالرقم 999؛ وللحريق 997، وللإسعاف 998." },
  { en: "Never work alone: stay in pairs and tell someone your route.", ar: "لا تعملوا منفردين: ابقوا أزواجاً وأخبروا أحداً بمساركم." },
  { en: "Avoid the midday heat; rest and drink often.", ar: "تجنّبوا حرّ الظهيرة؛ استريحوا واشربوا كثيراً." },
  { en: "Keep a calm distance from camels and do not feed them.", ar: "حافظوا على مسافة هادئة من الإبل ولا تطعموها." },
];
