import type { Amount, PriorityLevel, WasteType } from "@/lib/rules/types";

/**
 * UI text in Arabic (default, right to left) and English.
 * Both languages share one type, so a missing translation is a compile error.
 */

export type Language = "ar" | "en";

export const LANGUAGES: readonly Language[] = ["ar", "en"];

export function directionOf(language: Language): "rtl" | "ltr" {
  return language === "ar" ? "rtl" : "ltr";
}

const en = {
  appName: "Dhafra EcoWatch",
  tagline: "Report desert waste in one minute. Protect the camels.",
  reportWaste: "Report waste",
  switchLanguage: "العربية",
  howItWorks: "Take a live photo. AI suggests what it is. You confirm. A clean-up crew goes there.",
  privacyNote: "Faces are blurred on your phone before upload. We never identify people or vehicles.",
  aiSuggestion: "AI suggestion",

  cameraStarting: "Starting camera…",
  cameraDenied: "Camera access is blocked. Allow the camera in your browser settings and try again.",
  cameraUnavailable: "No camera found on this device.",
  locationWaiting: "Finding your location…",
  locationDenied: "Location is blocked. Allow location in your browser settings: responders need it to find the waste.",
  locationPoor: "Location is not precise yet ({accuracy} m). Step into the open and wait a moment.",
  locationReady: "Location ready (±{accuracy} m)",
  capture: "Take photo",
  retry: "Try again",
  cancel: "Cancel",

  protectingPrivacy: "Blurring faces on your phone…",
  privacyFailed: "Couldn't protect privacy on this photo. Please retake.",
  uploading: "Sending photo…",
  analysing: "AI is looking at the photo…",

  wasteFound: "Waste found?",
  yes: "Yes",
  no: "No",
  wasteTypes: "Waste types",
  amount: "Amount",
  riskToAnimals: "Risk to animals",
  confidence: "Confidence",
  correct: "Correct",
  confirm: "Confirm",
  edit: "Edit",
  keepForTraining: "Let this photo help improve the AI",
  boxLabel: "Box {n}: {label}",

  thanksTitle: "Thank you!",
  thanksNew: "A new waste spot was added to the map.",
  thanksMerged: "You are not alone: {count} reports here.",
  thanksNoWaste: "Thanks. No waste was recorded.",
  pointsEarned: "+{points} points",
  priority: "Priority",
  reportAnother: "Report another",
  home: "Home",

  hazardTitle: "Don't touch it",
  hazardBody: "Keep people and animals away. This spot is marked critical and flagged for the authorities.",
  understood: "I understand",

  errorRetake: "Please retake the photo.",
  errorTooOld: "The photo is too old. Please take a new one.",
  errorGps: "Location is missing or not precise enough. Please try again in the open.",
  errorScreen: "This looks like a photo of a screen or a printout. Please photograph the waste itself.",
  errorBlurry: "The photo is too blurry. Please hold still and retake.",
  errorRateLimited: "You've sent many reports this hour. Please try again later.",
  errorAiUnavailable: "The AI is busy right now. Please try again in a few minutes.",
  errorNetwork: "No connection. Check your signal and try again.",
  errorGeneric: "Something went wrong. Please try again.",
  demoBadge: "Demo mode: AI answers are fixed examples",
  photoAlt: "Your photo of the reported place, with faces blurred",
  reportTime: "Report took {seconds} s",
  confirmFailed: "Couldn't save your confirmation. Your report is kept: try again.",
  loading: "Loading…",
  responderLink: "I'm a responder",
  responderTitle: "Responder sign-in",
  responderIntro: "Responders clean up reported spots. Enter the invite code from the EcoWatch team.",
  inviteCode: "Invite code",
  nicknameOptional: "Your name (optional, shown to the team)",
  signIn: "Sign in",
  errorWrongCode: "That code is not right. Check it and try again.",
  responderWelcome: "You're signed in as a responder.",
  worklistTitle: "Spots to clean",
  worklistEmpty: "No open spots right now. Thank you!",
  refresh: "Refresh",
  claim: "I'll clean this",
  release: "Release",
  directions: "Directions",
  claimedByMe: "Claimed by you",
  claimedByOther: "Claimed by another responder",
  awaitingReview: "Waiting for review",
  reportsCount: "{count} reports",
  distanceAway: "{distance} away",
  reportedAgo: "Reported {time}",
  spotPhotoAlt: "Reported waste at this spot",
  hazardBadge: "Hazard: do not touch",
  errorConflict: "This changed in the meantime. Refresh and try again.",
  notResponder: "This page is for responders.",
  released: "Released. The spot is open again.",
  worklistTruncated: "Showing the 200 most urgent spots.",
  opensNewTab: "opens in a new tab",
} as const;

type Messages = { readonly [K in keyof typeof en]: string };

const ar: Messages = {
  appName: "رقابة الظفرة البيئية",
  tagline: "بلّغ عن نفايات الصحراء في دقيقة واحدة. احمِ الإبل.",
  reportWaste: "بلّغ عن نفايات",
  switchLanguage: "English",
  howItWorks: "التقط صورة مباشرة. يقترح الذكاء الاصطناعي نوعها. أنت تؤكد. ويتوجه فريق التنظيف إلى المكان.",
  privacyNote: "تُموَّه الوجوه على هاتفك قبل الرفع. لا نتعرف أبداً على الأشخاص أو المركبات.",
  aiSuggestion: "اقتراح الذكاء الاصطناعي",

  cameraStarting: "جارٍ تشغيل الكاميرا…",
  cameraDenied: "الوصول إلى الكاميرا محظور. اسمح بالكاميرا من إعدادات المتصفح ثم حاول مجدداً.",
  cameraUnavailable: "لا توجد كاميرا على هذا الجهاز.",
  locationWaiting: "جارٍ تحديد موقعك…",
  locationDenied: "الموقع محظور. اسمح بالموقع من إعدادات المتصفح، فالفريق يحتاجه للوصول إلى النفايات.",
  locationPoor: "الموقع غير دقيق بعد ({accuracy} م). انتقل إلى مكان مكشوف وانتظر قليلاً.",
  locationReady: "الموقع جاهز (±{accuracy} م)",
  capture: "التقط صورة",
  retry: "حاول مجدداً",
  cancel: "إلغاء",

  protectingPrivacy: "جارٍ تمويه الوجوه على هاتفك…",
  privacyFailed: "تعذّرت حماية الخصوصية في هذه الصورة. يرجى إعادة التصوير.",
  uploading: "جارٍ إرسال الصورة…",
  analysing: "الذكاء الاصطناعي يفحص الصورة…",

  wasteFound: "هل توجد نفايات؟",
  yes: "نعم",
  no: "لا",
  wasteTypes: "أنواع النفايات",
  amount: "الكمية",
  riskToAnimals: "الخطر على الحيوانات",
  confidence: "درجة الثقة",
  correct: "صحيح",
  confirm: "تأكيد",
  edit: "تعديل",
  keepForTraining: "اسمح باستخدام هذه الصورة لتحسين الذكاء الاصطناعي",
  boxLabel: "المربع {n}: {label}",

  thanksTitle: "شكراً لك!",
  thanksNew: "أُضيف موقع نفايات جديد إلى الخريطة.",
  thanksMerged: "لست وحدك: {count} بلاغات هنا.",
  thanksNoWaste: "شكراً. لم تُسجَّل أي نفايات.",
  pointsEarned: "+{points} نقطة",
  priority: "الأولوية",
  reportAnother: "بلاغ آخر",
  home: "الرئيسية",

  hazardTitle: "لا تلمسها",
  hazardBody: "أبعد الناس والحيوانات. صُنّف هذا الموقع حرجاً وأُبلغت الجهات المختصة.",
  understood: "فهمت",

  errorRetake: "يرجى إعادة التقاط الصورة.",
  errorTooOld: "الصورة قديمة. يرجى التقاط صورة جديدة.",
  errorGps: "الموقع مفقود أو غير دقيق. حاول مجدداً في مكان مكشوف.",
  errorScreen: "تبدو هذه صورة لشاشة أو ورقة مطبوعة. يرجى تصوير النفايات نفسها.",
  errorBlurry: "الصورة غير واضحة. ثبّت يدك وأعد التصوير.",
  errorRateLimited: "أرسلت بلاغات كثيرة هذه الساعة. يرجى المحاولة لاحقاً.",
  errorAiUnavailable: "الذكاء الاصطناعي مشغول الآن. حاول بعد دقائق.",
  errorNetwork: "لا يوجد اتصال. تحقق من الشبكة وحاول مجدداً.",
  errorGeneric: "حدث خطأ ما. يرجى المحاولة مجدداً.",
  demoBadge: "الوضع التجريبي: إجابات الذكاء الاصطناعي أمثلة ثابتة",
  photoAlt: "صورتك للمكان المُبلَّغ عنه، مع تمويه الوجوه",
  reportTime: "استغرق البلاغ {seconds} ث",
  confirmFailed: "تعذّر حفظ تأكيدك. بلاغك محفوظ: حاول مجدداً.",
  loading: "جارٍ التحميل…",
  responderLink: "أنا من فريق التنظيف",
  responderTitle: "دخول فريق التنظيف",
  responderIntro: "فريق التنظيف ينظّف المواقع المُبلَّغ عنها. أدخل رمز الدعوة من فريق رقابة الظفرة.",
  inviteCode: "رمز الدعوة",
  nicknameOptional: "اسمك (اختياري، يظهر للفريق)",
  signIn: "دخول",
  errorWrongCode: "الرمز غير صحيح. تحقق منه وحاول مجدداً.",
  responderWelcome: "دخلت بصفتك من فريق التنظيف.",
  worklistTitle: "مواقع للتنظيف",
  worklistEmpty: "لا توجد مواقع مفتوحة الآن. شكراً لك!",
  refresh: "تحديث",
  claim: "سأنظّف هذا الموقع",
  release: "إلغاء الحجز",
  directions: "الاتجاهات",
  claimedByMe: "محجوز لك",
  claimedByOther: "محجوز لعضو آخر في الفريق",
  awaitingReview: "بانتظار المراجعة",
  reportsCount: "{count} بلاغات",
  distanceAway: "على بُعد {distance}",
  reportedAgo: "أُبلغ عنه {time}",
  spotPhotoAlt: "النفايات المُبلَّغ عنها في هذا الموقع",
  hazardBadge: "خطر: لا تلمسه",
  errorConflict: "تغيّر هذا في الأثناء. حدّث الصفحة وحاول مجدداً.",
  notResponder: "هذه الصفحة لفريق التنظيف.",
  released: "تم إلغاء الحجز. الموقع مفتوح مجدداً.",
  worklistTruncated: "تظهر أكثر 200 موقع إلحاحاً.",
  opensNewTab: "يفتح في علامة تبويب جديدة",
};

export type MessageKey = keyof typeof en;

export const MESSAGES: Readonly<Record<Language, Messages>> = { en, ar };

/** Replaces {name} placeholders. Unknown placeholders are left visible so they are noticed. */
export function format(template: string, values: Readonly<Record<string, string | number>> = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

export const WASTE_TYPE_LABELS: Readonly<Record<WasteType, Readonly<Record<Language, string>>>> = {
  plastic_bag: { en: "Plastic bags", ar: "أكياس بلاستيكية" },
  rope_or_net: { en: "Rope or net", ar: "حبال أو شباك" },
  plastic_bottle: { en: "Plastic bottles", ar: "عبوات بلاستيكية" },
  food_waste: { en: "Food waste", ar: "بقايا طعام" },
  glass: { en: "Glass", ar: "زجاج" },
  metal_can: { en: "Metal cans", ar: "علب معدنية" },
  construction_debris: { en: "Construction debris", ar: "مخلفات بناء" },
  hazardous: { en: "Hazardous", ar: "مواد خطرة" },
  other: { en: "Other", ar: "أخرى" },
};

export const AMOUNT_LABELS: Readonly<Record<Amount, Readonly<Record<Language, string>>>> = {
  none: { en: "None", ar: "لا شيء" },
  small: { en: "Small (1 bag)", ar: "قليلة (كيس واحد)" },
  medium: { en: "Medium (2–5 bags)", ar: "متوسطة (2–5 أكياس)" },
  large: { en: "Large (5+ bags)", ar: "كبيرة (أكثر من 5 أكياس)" },
};

export const LEVEL_LABELS: Readonly<Record<PriorityLevel, Readonly<Record<Language, string>>>> = {
  low: { en: "Low", ar: "منخفضة" },
  medium: { en: "Medium", ar: "متوسطة" },
  high: { en: "High", ar: "عالية" },
  critical: { en: "Critical", ar: "حرجة" },
};
