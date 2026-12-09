import { distanceMeters } from "@/lib/rules/geo";
import type { AnimalRisk, SpotStatus, WasteType } from "@/lib/rules/types";

/**
 * Hotspots and patterns "so far": where litter keeps gathering and what it is made of, from
 * spots already reported. Descriptive only: a count of the past, not a prediction. Works on
 * the rounded public locations (about 110 m), never exact ones.
 */

/** A hotspot is every spot within this distance of its densest spot, so none spreads further. */
export const HOTSPOT_LINK_M = 1500;
/** Litter "came back" when a new spot is this close to one cleaned before it. */
export const CAME_BACK_M = 300;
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
  /** Spots first reported within CAME_BACK_M of a spot cleaned before them: litter that came back. */
  readonly cameBack: number;
  readonly highRisk: number;
  readonly types: readonly TypeCount[];
  readonly weekendShare: number;
  readonly weekendSpots: number;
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

export function uaeWeekday(iso: string): number {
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

/**
 * Groups spots around their densest points: the spot with the most neighbours within
 * HOTSPOT_LINK_M takes all its unassigned neighbours, then the next. Unlike chaining, a group
 * can never stretch along a road for kilometres (code review 2026-12-09).
 */
export function groupNearby(spots: readonly PatternSpot[]): PatternSpot[][] {
  const neighbours = spots.map((spot) => spots.flatMap((other, index) => (distanceMeters(spot, other) <= HOTSPOT_LINK_M ? [index] : [])));
  const order = spots.map((_, index) => index).sort((a, b) => neighbours[b].length - neighbours[a].length || a - b);
  const isTaken = new Array<boolean>(spots.length).fill(false);
  const groups: PatternSpot[][] = [];
  for (const seed of order) {
    if (isTaken[seed]) {
      continue;
    }
    const members = neighbours[seed].filter((index) => !isTaken[index]);
    for (const index of members) {
      isTaken[index] = true;
    }
    groups.push(members.map((index) => spots[index]));
  }
  return groups;
}

/** A spot counts as "came back" when a spot within CAME_BACK_M was cleaned before it was first reported. */
function countCameBack(group: readonly PatternSpot[]): number {
  const cleaned = group.filter((spot) => spot.cleanedAt !== null);
  return group.filter((spot) => {
    const reportedAt = Date.parse(spot.firstReportedAt);
    return cleaned.some((other) => other !== spot && Date.parse(other.cleanedAt ?? "") < reportedAt && distanceMeters(other, spot) <= CAME_BACK_M);
  }).length;
}

/** The smallest member's rounded position: stays the same as spots are added elsewhere in the group. */
function keyOf(group: readonly PatternSpot[]): string {
  return group.map((spot) => `${spot.lat.toFixed(3)},${spot.lng.toFixed(3)}`).sort()[0];
}

function describe(group: readonly PatternSpot[], key: string): Hotspot {
  const lat = group.reduce((sum, spot) => sum + spot.lat, 0) / group.length;
  const lng = group.reduce((sum, spot) => sum + spot.lng, 0) / group.length;
  const centre = { lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000 };
  const reported = group.map((spot) => spot.firstReportedAt).sort();
  const weekend = group.filter((spot) => WEEKEND_DAYS.has(uaeWeekday(spot.firstReportedAt))).length;
  return {
    key,
    centre,
    radiusMeters: Math.round(Math.max(...group.map((spot) => distanceMeters(centre, spot)))),
    spots: group.length,
    reports: group.reduce((sum, spot) => sum + spot.reportCount, 0),
    open: group.filter((spot) => spot.status !== "cleaned").length,
    cleaned: group.filter((spot) => spot.status === "cleaned").length,
    cameBack: countCameBack(group),
    highRisk: group.filter((spot) => spot.animalRisk === "high").length,
    types: countTypes(group),
    weekendShare: Math.round((weekend / group.length) * 100),
    weekendSpots: weekend,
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
  const used = new Map<string, number>();
  const hotspots = groupNearby(spots)
    .filter((group) => group.length >= HOTSPOT_MIN_SPOTS)
    .map((group) => {
      // Two groups can share a rounded smallest member; a suffix keeps keys unique.
      const base = keyOf(group);
      const seen = used.get(base) ?? 0;
      used.set(base, seen + 1);
      return describe(group, seen === 0 ? base : `${base}#${seen}`);
    })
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
