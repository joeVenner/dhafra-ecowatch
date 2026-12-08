import { z } from "zod";
import type { PublicSpot } from "@/lib/public/spots";
import { WASTE_TYPES, type WasteType } from "@/lib/rules/types";

/**
 * Aggregates for the public insights page (US-7). Pure: built only from public spots
 * (already rounded, no people) and per-report time/language/channel. Days and hours are
 * in UAE time, which is UTC+4 all year.
 */

export const UAE_UTC_OFFSET_HOURS = 4;
export const INSIGHTS_DAYS = 14;
export const HOTSPOT_LIMIT = 5;
export const INSIGHTS_REPORT_LIMIT = 10_000;

export const REPORT_LANGUAGES = ["ar", "en", "unknown"] as const;
export const REPORT_CHANNELS = ["web", "qr", "whatsapp"] as const;

export interface InsightReport {
  readonly createdAt: string;
  readonly uiLanguage: string | null;
  readonly channel: string;
}

const countSchema = z.number().int().nonnegative();

export const insightsSchema = z.object({
  totals: z.object({
    spots: countSchema,
    open: countSchema,
    inProgress: countSchema,
    cleaned: countSchema,
    reports: countSchema,
    kgRemoved: z.number().nonnegative(),
    bagsFilled: countSchema,
    /** How many of the spots are generated sample history (labelled on every page that shows totals). */
    sampleSpots: countSchema,
  }),
  medianHoursToClean: z.number().nonnegative().nullable(),
  wasteTypes: z.array(z.object({ type: z.enum(WASTE_TYPES), count: countSchema })),
  reportsByDay: z.array(z.object({ date: z.string(), count: countSchema })),
  /** Spots cleaned per UAE day, same days as reportsByDay (clean-up dates are already day-only). */
  cleanedByDay: z.array(z.object({ date: z.string(), count: countSchema })),
  reportsByHour: z.array(countSchema).length(24),
  languages: z.record(z.enum(REPORT_LANGUAGES), countSchema),
  channels: z.record(z.enum(REPORT_CHANNELS), countSchema),
  hotspots: z.array(
    z.object({ lat: z.number(), lng: z.number(), reportCount: countSchema, wasteTypes: z.array(z.enum(WASTE_TYPES)), status: z.string() }),
  ),
});
export type Insights = z.infer<typeof insightsSchema>;

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** Shifts a UTC instant into UAE wall-clock time (read it back with getUTC* methods). */
function toUae(date: Date): Date {
  return new Date(date.getTime() + UAE_UTC_OFFSET_HOURS * HOUR_MS);
}

function uaeDateKey(date: Date): string {
  return toUae(date).toISOString().slice(0, 10);
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeInsights(spots: readonly PublicSpot[], reports: readonly InsightReport[], now: Date): Insights {
  let open = 0;
  let inProgress = 0;
  let cleaned = 0;
  let kgRemoved = 0;
  let bagsFilled = 0;
  let sampleSpots = 0;
  const hoursToClean: number[] = [];
  const wasteCounts = new Map<WasteType, number>();

  for (const spot of spots) {
    if (spot.status === "open") {
      open += 1;
    } else if (spot.status === "cleaned") {
      cleaned += 1;
    } else {
      inProgress += 1;
    }
    sampleSpots += spot.isSample ? 1 : 0;
    kgRemoved += spot.kgRemoved ?? 0;
    bagsFilled += spot.bagsFilled ?? 0;
    if (spot.status === "cleaned" && spot.cleanedAt) {
      const hours = (Date.parse(spot.cleanedAt) - Date.parse(spot.firstReportedAt)) / HOUR_MS;
      if (Number.isFinite(hours) && hours >= 0) {
        hoursToClean.push(hours);
      }
    }
    for (const type of new Set(spot.wasteTypes)) {
      wasteCounts.set(type, (wasteCounts.get(type) ?? 0) + 1);
    }
  }

  // Last INSIGHTS_DAYS UAE calendar days, oldest first, including empty days.
  const dayCounts = new Map<string, number>();
  for (let offset = INSIGHTS_DAYS - 1; offset >= 0; offset -= 1) {
    dayCounts.set(uaeDateKey(new Date(now.getTime() - offset * DAY_MS)), 0);
  }
  const cleanedCounts = new Map([...dayCounts.keys()].map((key) => [key, 0]));
  for (const spot of spots) {
    const key = spot.status === "cleaned" && spot.cleanedAt ? spot.cleanedAt.slice(0, 10) : null;
    if (key && cleanedCounts.has(key)) {
      cleanedCounts.set(key, (cleanedCounts.get(key) ?? 0) + 1);
    }
  }
  const reportsByHour: number[] = Array.from({ length: 24 }, () => 0);
  const languages = { ar: 0, en: 0, unknown: 0 };
  const channels = { web: 0, qr: 0, whatsapp: 0 };

  for (const report of reports) {
    const createdAt = new Date(report.createdAt);
    if (Number.isNaN(createdAt.getTime())) {
      continue;
    }
    const key = uaeDateKey(createdAt);
    if (dayCounts.has(key)) {
      dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
    }
    reportsByHour[toUae(createdAt).getUTCHours()] += 1;
    if (report.uiLanguage === "ar" || report.uiLanguage === "en") {
      languages[report.uiLanguage] += 1;
    } else {
      languages.unknown += 1;
    }
    if (report.channel === "web" || report.channel === "qr" || report.channel === "whatsapp") {
      channels[report.channel] += 1;
    }
  }

  const hours = median(hoursToClean);
  return {
    totals: {
      spots: spots.length,
      open,
      inProgress,
      cleaned,
      reports: reports.length,
      kgRemoved: round1(kgRemoved),
      bagsFilled,
      sampleSpots,
    },
    medianHoursToClean: hours === null ? null : round1(hours),
    wasteTypes: [...wasteCounts.entries()]
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count || WASTE_TYPES.indexOf(a.type) - WASTE_TYPES.indexOf(b.type)),
    reportsByDay: [...dayCounts.entries()].map(([date, count]) => ({ date, count })),
    cleanedByDay: [...cleanedCounts.entries()].map(([date, count]) => ({ date, count })),
    reportsByHour,
    languages,
    channels,
    hotspots: spots
      .filter((spot) => spot.reportCount >= 2 && spot.status !== "cleaned")
      .toSorted((a, b) => b.reportCount - a.reportCount)
      .slice(0, HOTSPOT_LIMIT)
      .map((spot) => ({ lat: spot.lat, lng: spot.lng, reportCount: spot.reportCount, wasteTypes: [...spot.wasteTypes], status: spot.status })),
  };
}
