import { distanceMeters } from "@/lib/rules/geo";
import type { AnimalRisk, SpotStatus, WasteType } from "@/lib/rules/types";

/**
 * Hotspots and patterns "so far": where litter keeps gathering and what it is made of, from
 * spots already reported. Descriptive only: a count of the past, not a prediction. Works on
 * the rounded public locations (about 110 m), never exact ones.
 */

/** Spots closer than this (chained) belong to one hotspot. */
export const HOTSPOT_LINK_M = 1500;
/** A place needs this many spots before it is called a hotspot. */
export const HOTSPOT_MIN_SPOTS = 5;
export const HOTSPOT_MAX = 10;
/** Since 2022 the UAE weekend is Saturday and Sunday. */
const WEEKEND_DAYS: ReadonlySet<number> = new Set([0, 6]);
/** Days are counted in UAE time (UTC+4, no daylight saving). */
const UAE_OFFSET_MS = 4 * 60 * 60 * 1000;

export interface PatternSpot {
  readonly lat: number;
  readonly lng: number;
  readonly status: SpotStatus;
  readonly wasteTypes: readonly WasteType[];
  readonly animalRisk: AnimalRisk | null;
  readonly reportCount: number;
  readonly firstReportedAt: string;
  readonly cleanedAt: string | null;
  readonly isSample: boolean;
}

export interface TypeCount {
  readonly type: WasteType;
  readonly count: number;
}

export interface Hotspot {
  /** Stable while the hotspot's spots stay the same: the rounded centre. */
  readonly key: string;
  readonly centre: { readonly lat: number; readonly lng: number };
  readonly radiusMeters: number;
  readonly spots: number;
  readonly reports: number;
  readonly open: number;
  readonly cleaned: number;
  /** Spots first reported after another spot here was cleaned: litter that came back. */
  readonly cameBack: number;
  readonly highRisk: number;
  readonly types: readonly TypeCount[];
  readonly weekendShare: number | null;
  readonly firstSeen: string;
  readonly lastSeen: string;
  readonly samples: number;
}

export interface Patterns {
  readonly spots: number;
  readonly samples: number;
  readonly hotspots: readonly Hotspot[];
  /** Spots by UAE weekday, Sunday (0) to Saturday (6). */
  readonly byWeekday: readonly number[];
  readonly types: readonly TypeCount[];
}

function uaeWeekday(iso: string): number {
  return new Date(Date.parse(iso) + UAE_OFFSET_MS).getUTCDay();
}

function countTypes(spots: readonly PatternSpot[]): TypeCount[] {
  const counts = new Map<WasteType, number>();
  for (const spot of spots) {
    for (const type of new Set(spot.wasteTypes)) {
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
  }
  return [...counts.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
}

/** Groups spots that chain together within HOTSPOT_LINK_M (single linkage, union-find). */
export function groupNearby(spots: readonly PatternSpot[]): PatternSpot[][] {
  const parent = spots.map((_, index) => index);
  const find = (index: number): number => {
    let root = index;
    while (parent[root] !== root) {
      root = parent[root];
    }
    parent[index] = root;
    return root;
  };
  for (let a = 0; a < spots.length; a += 1) {
    for (let b = a + 1; b < spots.length; b += 1) {
      if (distanceMeters(spots[a], spots[b]) <= HOTSPOT_LINK_M) {
        parent[find(a)] = find(b);
      }
    }
  }
  const groups = new Map<number, PatternSpot[]>();
  spots.forEach((spot, index) => {
    const root = find(index);
    groups.set(root, [...(groups.get(root) ?? []), spot]);
  });
  return [...groups.values()];
}

function describe(group: readonly PatternSpot[]): Hotspot {
  const lat = group.reduce((sum, spot) => sum + spot.lat, 0) / group.length;
  const lng = group.reduce((sum, spot) => sum + spot.lng, 0) / group.length;
  const centre = { lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000 };
  const firstCleanedAt = group.flatMap((spot) => (spot.cleanedAt ? [Date.parse(spot.cleanedAt)] : [])).sort((a, b) => a - b)[0];
  const reported = group.map((spot) => spot.firstReportedAt).sort();
  const weekend = group.filter((spot) => WEEKEND_DAYS.has(uaeWeekday(spot.firstReportedAt))).length;
  return {
    key: `${centre.lat.toFixed(3)},${centre.lng.toFixed(3)}`,
    centre,
    radiusMeters: Math.round(Math.max(...group.map((spot) => distanceMeters(centre, spot)))),
    spots: group.length,
    reports: group.reduce((sum, spot) => sum + spot.reportCount, 0),
    open: group.filter((spot) => spot.status !== "cleaned").length,
    cleaned: group.filter((spot) => spot.status === "cleaned").length,
    cameBack: firstCleanedAt === undefined ? 0 : group.filter((spot) => Date.parse(spot.firstReportedAt) > firstCleanedAt).length,
    highRisk: group.filter((spot) => spot.animalRisk === "high").length,
    types: countTypes(group),
    weekendShare: group.length === 0 ? null : Math.round((weekend / group.length) * 100),
    firstSeen: reported[0],
    lastSeen: reported[reported.length - 1],
    samples: group.filter((spot) => spot.isSample).length,
  };
}

/** Hotspots (most spots first, then most that came back) and overall patterns. */
export function findPatterns(spots: readonly PatternSpot[]): Patterns {
  const byWeekday = [0, 0, 0, 0, 0, 0, 0];
  for (const spot of spots) {
    byWeekday[uaeWeekday(spot.firstReportedAt)] += 1;
  }
  const hotspots = groupNearby(spots)
    .filter((group) => group.length >= HOTSPOT_MIN_SPOTS)
    .map(describe)
    .sort((a, b) => b.spots - a.spots || b.cameBack - a.cameBack || a.key.localeCompare(b.key))
    .slice(0, HOTSPOT_MAX);
  return {
    spots: spots.length,
    samples: spots.filter((spot) => spot.isSample).length,
    hotspots,
    byWeekday,
    types: countTypes(spots),
  };
}
