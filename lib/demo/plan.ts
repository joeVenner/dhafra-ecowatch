/**
 * Sample history for the hackathon demo database (Phase C). Pure and deterministic: the same
 * seed and `now` always give the same plan, so it can be tested and re-run. People are referred
 * to by index; scripts/seed-demo.mjs turns the plan into rows and marks every row `is_demo`.
 *
 * No imports on purpose: the seed script runs this file directly with Node's type stripping.
 */

export const DEMO_SPOT_COUNT = 140;
export const DEMO_DAYS = 42;
export const DEMO_REPORTER_COUNT = 36;
export const DEMO_WORKER_NAMES = ["salem", "hamdan", "mariam", "rashid", "aisha", "khalifa"] as const;
export const DEMO_SUPERVISOR_NAMES = ["noura", "saeed"] as const;
/** Sample photos uploaded once to the private bucket (scripts/seed-assets), one or two per kind of waste. */
export const DEMO_PHOTOS = [
  "demo/litter-1.jpg",
  "demo/litter-2.jpg",
  "demo/litter-3.jpg",
  "demo/litter-food.jpg",
  "demo/litter-rope.jpg",
  "demo/litter-glass.jpg",
  "demo/litter-hazard.jpg",
  "demo/litter-pile.jpg",
] as const;
/** The "after" photo every sample clean-up uses. */
export const DEMO_AFTER_PHOTO = "demo/litter-4.jpg";
/** Stored as the model name of sample AI outputs, so nobody mistakes them for real model output. */
export const DEMO_AI_MODEL = "sample-data";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Real places in Al Dhafra, so the map and hotspots look like the region. */
const AREAS = [
  { name: "liwa", lat: 23.13, lng: 53.77, weight: 4 },
  { name: "tal_moreeb", lat: 23.04, lng: 53.8, weight: 3 },
  { name: "madinat_zayed", lat: 23.69, lng: 53.71, weight: 3 },
  { name: "ghayathi", lat: 23.84, lng: 52.81, weight: 2 },
  { name: "ruwais", lat: 24.11, lng: 52.73, weight: 2 },
  { name: "mirfa", lat: 24.1, lng: 53.44, weight: 2 },
  { name: "sila", lat: 24.03, lng: 51.76, weight: 1 },
] as const;

type DemoPhoto = (typeof DEMO_PHOTOS)[number];

/** What a sample photo shows, with the short AI description the real vision model would write for it. */
interface WasteMix {
  readonly types: readonly string[];
  readonly photos: readonly DemoPhoto[];
  readonly hazard: "none" | "gas_canister";
  readonly scene: "desert_open" | "campsite";
  readonly titleEn: string;
  readonly titleAr: string;
  readonly reasonEn: string;
  readonly reasonAr: string;
}

const WASTE_MIX: readonly WasteMix[] = [
  {
    types: ["plastic_bag", "plastic_bottle"],
    photos: ["demo/litter-1.jpg"],
    hazard: "none",
    scene: "desert_open",
    titleEn: "Plastic bottles and bags",
    titleAr: "زجاجات وأكياس بلاستيكية",
    reasonEn: "Plastic bottles and a torn bag lie on open sand near grazing land.",
    reasonAr: "زجاجات بلاستيكية وكيس ممزق ملقاة على رمال مكشوفة قرب مناطق الرعي.",
  },
  {
    types: ["plastic_bag", "food_waste"],
    photos: ["demo/litter-food.jpg"],
    hazard: "none",
    scene: "campsite",
    titleEn: "Food waste at an old campsite",
    titleAr: "بقايا طعام في موقع تخييم",
    reasonEn: "Leftover food, plates and a plastic bag were left beside a cold fire pit.",
    reasonAr: "بقايا طعام وأطباق وكيس بلاستيكي تُركت بجانب موقد نار مطفأ.",
  },
  {
    types: ["plastic_bottle", "metal_can"],
    photos: ["demo/litter-2.jpg"],
    hazard: "none",
    scene: "desert_open",
    titleEn: "Bottles and drink cans",
    titleAr: "زجاجات وعلب مشروبات",
    reasonEn: "Plastic bottles and metal cans are scattered across the sand.",
    reasonAr: "زجاجات بلاستيكية وعلب معدنية متناثرة على الرمال.",
  },
  {
    types: ["rope_or_net", "plastic_bag"],
    photos: ["demo/litter-rope.jpg"],
    hazard: "none",
    scene: "desert_open",
    titleEn: "Rope and plastic netting",
    titleAr: "حبال وشباك بلاستيكية",
    reasonEn: "A tangle of rope and netting is half buried where it could trap a camel's legs.",
    reasonAr: "تشابك من الحبال والشباك نصف مدفون وقد يعلق بأرجل الإبل.",
  },
  {
    types: ["construction_debris"],
    photos: ["demo/litter-3.jpg"],
    hazard: "none",
    scene: "desert_open",
    titleEn: "Dumped construction debris",
    titleAr: "مخلفات بناء ملقاة",
    reasonEn: "Bricks and broken blocks were dumped on the gravel plain.",
    reasonAr: "طوب وكتل مكسورة أُلقيت على السهل الحصوي.",
  },
  {
    types: ["food_waste", "metal_can", "plastic_bag"],
    photos: ["demo/litter-pile.jpg"],
    hazard: "none",
    scene: "campsite",
    titleEn: "Pile of rubbish bags",
    titleAr: "كومة أكياس قمامة",
    reasonEn: "Torn rubbish bags are spilling food packaging and cans onto the sand.",
    reasonAr: "أكياس قمامة ممزقة تتسرب منها عبوات الطعام والعلب إلى الرمال.",
  },
  {
    types: ["glass", "metal_can"],
    photos: ["demo/litter-glass.jpg"],
    hazard: "none",
    scene: "desert_open",
    titleEn: "Broken glass and cans",
    titleAr: "زجاج مكسور وعلب",
    reasonEn: "Glass bottles, one of them broken, lie with crushed cans on the sand.",
    reasonAr: "زجاجات زجاجية إحداها مكسورة مع علب مسحوقة على الرمال.",
  },
  {
    types: ["plastic_bag"],
    photos: ["demo/litter-2.jpg", "demo/litter-1.jpg"],
    hazard: "none",
    scene: "desert_open",
    titleEn: "Plastic bag caught in a shrub",
    titleAr: "كيس بلاستيكي عالق في شجيرة",
    reasonEn: "A plastic bag is snagged in a shrub where camels feed.",
    reasonAr: "كيس بلاستيكي عالق في شجيرة تتغذى منها الإبل.",
  },
  {
    types: ["hazardous", "other"],
    photos: ["demo/litter-hazard.jpg"],
    hazard: "gas_canister",
    scene: "campsite",
    titleEn: "Gas canister and batteries",
    titleAr: "أسطوانة غاز وبطاريات",
    reasonEn: "A gas canister, used batteries and burnt remains are a hazard; do not touch them.",
    reasonAr: "أسطوانة غاز وبطاريات مستعملة وبقايا محترقة تشكل خطراً؛ لا تلمسها.",
  },
];

export type DemoStatus = "open" | "claimed" | "pending_review" | "cleaned" | "flagged";
export type DemoLevel = "low" | "medium" | "high" | "critical";

export interface DemoReport {
  readonly reporter: number;
  readonly createdAt: string;
  readonly lat: number;
  readonly lng: number;
  readonly gpsAccuracyM: number;
  readonly uiLanguage: "ar" | "en";
  readonly channel: "web" | "qr";
  readonly photo: string;
  /** What the AI said about this photo (sample text, stored with model DEMO_AI_MODEL). */
  readonly ai: DemoAiAnalysis;
}

/** Same shape as the real vision output (lib/ai/schemas.ts), so the app reads it the same way. */
export interface DemoAiAnalysis {
  readonly waste_present: true;
  readonly plausibility: "ok";
  readonly waste_types: readonly string[];
  readonly hazard_detail: "none" | "gas_canister";
  readonly amount: "small" | "medium" | "large";
  readonly animal_risk: "low" | "medium" | "high";
  readonly scene: "desert_open" | "campsite";
  readonly lighting: "day";
  readonly boxes: readonly [];
  readonly confidence: "low" | "medium" | "high";
  readonly title_en: string;
  readonly title_ar: string;
  readonly reason_en: string;
  readonly reason_ar: string;
}

export interface DemoCleanup {
  readonly worker: number;
  readonly createdAt: string;
  readonly aiVerdict: "cleaned" | "partial";
  /** null while it waits for the human decision. */
  readonly decidedAt: string | null;
  readonly kgRemoved: number;
  readonly bagsFilled: number;
}

export interface DemoSpot {
  readonly lat: number;
  readonly lng: number;
  readonly status: DemoStatus;
  readonly wasteTypes: readonly string[];
  readonly amount: "small" | "medium" | "large";
  readonly animalRisk: "low" | "medium" | "high";
  readonly level: DemoLevel;
  readonly score: number;
  readonly needsReview: boolean;
  readonly isHazard: boolean;
  readonly firstReportedAt: string;
  readonly lastReportedAt: string;
  readonly reports: readonly DemoReport[];
  /** Worker index (claim or assignment), if any. */
  readonly claimedBy: number | null;
  readonly claimedAt: string | null;
  readonly assignedTo: number | null;
  readonly cleanedAt: string | null;
  readonly cleanup: DemoCleanup | null;
}

export interface DemoPlan {
  readonly spots: readonly DemoSpot[];
  /** Points per reporter and per worker, matching the app's rules (10 per report, 50 when cleaned, 20 per clean-up). */
  readonly reporterPoints: readonly number[];
  readonly workerPoints: readonly number[];
}

/** Small seeded PRNG (mulberry32): deterministic and good enough for sample data. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const LEVEL_BASE: Readonly<Record<DemoLevel, number>> = { low: 10, medium: 35, high: 60, critical: 85 };

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Plans DEMO_SPOT_COUNT spots over the last DEMO_DAYS days. Older spots are mostly cleaned,
 * recent ones mostly open, so trends and "time to clean" look like a working pilot.
 */
export function planDemo(now: Date, seed = 20261208): DemoPlan {
  const random = createRandom(seed);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  const between = (low: number, high: number) => low + random() * (high - low);
  const areaPool = AREAS.flatMap((area) => Array.from({ length: area.weight }, () => area));
  const reporterPoints = Array.from({ length: DEMO_REPORTER_COUNT }, () => 0);
  const workerPoints = Array.from({ length: DEMO_WORKER_NAMES.length }, () => 0);
  const iso = (ms: number) => new Date(Math.min(ms, now.getTime() - 60_000)).toISOString();

  const spots: DemoSpot[] = [];
  for (let index = 0; index < DEMO_SPOT_COUNT; index += 1) {
    // More reports in recent weeks (growing pilot): skew the age towards today.
    const ageDays = DEMO_DAYS * random() ** 1.4;
    const first = now.getTime() - ageDays * DAY_MS - between(0, 10) * HOUR_MS;
    const area = pick(areaPool);
    const lat = round(area.lat + between(-0.08, 0.08), 5);
    const lng = round(area.lng + between(-0.08, 0.08), 5);
    const mix = pick(WASTE_MIX);
    const wasteTypes = mix.types;
    const isHazard = wasteTypes.includes("hazardous");
    const animalRisk = wasteTypes.some((type) => type === "plastic_bag" || type === "rope_or_net") ? pick(["medium", "high", "high"] as const) : pick(["low", "low", "medium"] as const);
    const amount = pick(["small", "small", "medium", "medium", "large"] as const);
    const level: DemoLevel = isHazard ? "critical" : animalRisk === "high" ? "high" : amount === "large" ? "high" : animalRisk === "medium" ? "medium" : "low";

    const reportCount = 1 + Math.floor(random() ** 2.2 * 4);
    // New open spots sometimes leave the AI unsure: those land in the review queue below.
    const isUnsure = random() < 0.15;
    const reports: DemoReport[] = [];
    let last = first;
    for (let r = 0; r < reportCount; r += 1) {
      // Follow-ups come hours apart but always before now (never clamped together onto "now").
      const at = r === 0 ? first : last + Math.min(between(2, 60) * HOUR_MS, (now.getTime() - last) * between(0.2, 0.7));
      last = at;
      const reporter = Math.floor(random() ** 1.6 * DEMO_REPORTER_COUNT);
      reporterPoints[reporter] += 10;
      reports.push({
        reporter,
        createdAt: iso(at),
        lat: round(lat + between(-0.0004, 0.0004), 6),
        lng: round(lng + between(-0.0004, 0.0004), 6),
        gpsAccuracyM: Math.round(between(4, 25)),
        uiLanguage: random() < 0.65 ? "ar" : "en",
        channel: random() < 0.88 ? "web" : "qr",
        photo: pick(mix.photos),
        ai: {
          waste_present: true,
          plausibility: "ok",
          waste_types: wasteTypes,
          hazard_detail: mix.hazard,
          amount,
          animal_risk: animalRisk,
          scene: mix.scene,
          lighting: "day",
          boxes: [],
          confidence: isUnsure ? "low" : random() < 0.7 ? "high" : "medium",
          title_en: mix.titleEn,
          title_ar: mix.titleAr,
          reason_en: mix.reasonEn,
          reason_ar: mix.reasonAr,
        },
      });
    }

    // Status by age: the older the report, the likelier it is cleaned.
    const roll = random();
    const cleanedChance = Math.min(0.9, ageDays / 10);
    let status: DemoStatus = "open";
    if (roll < cleanedChance) status = "cleaned";
    else if (roll < cleanedChance + 0.1) status = "claimed";
    else if (roll < cleanedChance + 0.14) status = "pending_review";
    else if (roll > 0.985) status = "flagged";

    const worker = Math.floor(random() * DEMO_WORKER_NAMES.length);
    let claimedBy: number | null = null;
    let claimedAt: string | null = null;
    let assignedTo: number | null = null;
    let cleanedAt: string | null = null;
    let cleanup: DemoCleanup | null = null;
    const claimMs = first + between(1, Math.max(1.5, Math.min(ageDays * 24 * 0.5, 72))) * HOUR_MS;

    if (status === "cleaned") {
      const doneMs = claimMs + between(2, 30) * HOUR_MS;
      cleanedAt = iso(doneMs);
      const kg = round(between(1, amount === "large" ? 60 : amount === "medium" ? 20 : 6), 1);
      cleanup = { worker, createdAt: iso(doneMs - 20 * 60_000), aiVerdict: "cleaned", decidedAt: cleanedAt, kgRemoved: kg, bagsFilled: Math.max(1, Math.round(kg / 4)) };
      workerPoints[worker] += 20;
      reporterPoints[reports[0].reporter] += 50;
    } else if (status === "claimed") {
      claimedBy = worker;
      claimedAt = iso(claimMs);
      assignedTo = random() < 0.6 ? worker : null;
    } else if (status === "pending_review") {
      claimedBy = worker;
      claimedAt = iso(claimMs);
      cleanup = { worker, createdAt: iso(claimMs + between(1, 6) * HOUR_MS), aiVerdict: "partial", decidedAt: null, kgRemoved: round(between(1, 8), 1), bagsFilled: 1 };
    } else if (status === "open") {
      assignedTo = random() < 0.35 ? worker : null;
    }

    // A few items wait for a worker admin: AI unsure on new reports, a doubtful clean-up.
    const needsReview = (status === "open" && isUnsure) || (status === "cleaned" && ageDays < 6 && random() < 0.3);

    spots.push({
      lat,
      lng,
      status,
      wasteTypes,
      amount,
      animalRisk,
      level,
      score: Math.min(100, LEVEL_BASE[level] + Math.min((reportCount - 1) * 5, 15)),
      needsReview,
      isHazard,
      firstReportedAt: iso(first),
      lastReportedAt: iso(last),
      reports,
      claimedBy,
      claimedAt,
      assignedTo,
      cleanedAt,
      cleanup,
    });
  }
  return { spots, reporterPoints, workerPoints };
}
