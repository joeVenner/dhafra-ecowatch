import type { Language } from "@/lib/i18n/messages";

/** Locale-aware display helpers for the worklist. Pure, so they are unit tested. */

export function formatDistance(meters: number, language: Language): string {
  const locale = language === "ar" ? "ar-AE" : "en-AE";
  if (meters < 1000) {
    return new Intl.NumberFormat(locale, { style: "unit", unit: "meter", maximumFractionDigits: 0 }).format(Math.round(meters / 10) * 10);
  }
  return new Intl.NumberFormat(locale, { style: "unit", unit: "kilometer", maximumFractionDigits: 1 }).format(meters / 1000);
}

const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

export function formatAge(from: Date, now: Date, language: Language): string {
  const elapsed = Math.max(0, now.getTime() - from.getTime());
  const format = new Intl.RelativeTimeFormat(language === "ar" ? "ar" : "en", { numeric: "auto" });
  for (const [unit, size] of UNITS) {
    if (elapsed >= size) {
      return format.format(-Math.floor(elapsed / size), unit);
    }
  }
  return format.format(0, "minute");
}
