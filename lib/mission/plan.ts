import { BASE_KIT, GENERAL_STEPS, HAZARD_STEPS, KIT_BY_TYPE, LARGE_LOAD_KIT, type Bilingual } from "@/lib/content/mission-safety";
import { distanceMeters, type LatLng } from "@/lib/rules/geo";
import type { Amount, AnimalRisk, PriorityLevel, WasteType } from "@/lib/rules/types";

/**
 * The crew mission plan, in plain rules so it works with no AI at all: which spots, in what
 * order, how many bags and people, what to bring and how to stay safe. The AI only writes a
 * short briefing around this plan.
 */

/** Room for a sensible half-day run; also bounds what an AI briefing is asked about. */
export const MISSION_MAX_STOPS = 8;
/** One run stays within this distance of where it starts: a half day, not a region tour. */
export const MISSION_RADIUS_M = 30_000;
/** Google Maps links opened in a phone browser honour at most 3 waypoints plus the destination. */
export const MAPS_STOPS_PER_LINK = 4;
/** Rule of thumb: one person per this many bags, never fewer than two (nobody works alone). */
export const BAGS_PER_PERSON = 8;
export const MIN_CREW = 2;

/**
 * Bags per amount: the top of the reporter's range for small (1) and medium (2–5); large is
 * "5+", so 10 is a planning assumption. An estimate, shown as one.
 */
export const BAGS_FOR_AMOUNT: Readonly<Record<Amount, number>> = { none: 0, small: 1, medium: 5, large: 10 };
/** An amount nobody gave is planned as medium. */
export const BAGS_IF_UNKNOWN = BAGS_FOR_AMOUNT.medium;

export interface MissionSpot {
  readonly id: string;
  readonly lat: number;
  readonly lng: number;
  readonly priorityLevel: PriorityLevel;
  readonly priorityScore: number;
  readonly wasteTypes: readonly WasteType[];
  readonly amount: Amount | null;
  readonly animalRisk: AnimalRisk | null;
  readonly isHazard: boolean;
}

export interface MissionStop {
  readonly spot: MissionSpot;
  /** Straight-line metres from the previous stop (or the start); null for the first stop without a start. */
  readonly legMeters: number | null;
  readonly bags: number;
}

export interface MissionPlan {
  readonly stops: readonly MissionStop[];
  /** Straight-line total, not road distance. */
  readonly totalMeters: number;
  readonly bags: number;
  readonly hasUnknownAmount: boolean;
  readonly people: number;
  readonly kit: readonly Bilingual[];
  readonly safetySteps: readonly Bilingual[];
  readonly hasHazard: boolean;
  readonly mapsLinks: readonly string[];
  /** Spots within reach left for another run because this one is full. */
  readonly leftOut: number;
  /** Spots too far from the start for this run. */
  readonly outOfRange: number;
  /** False when planned without the worker's position (anchored on the most urgent spot). */
  readonly hasStart: boolean;
}

const URGENT: ReadonlySet<PriorityLevel> = new Set(["critical", "high"]);

function bagsFor(spot: MissionSpot): number {
  // A hazard is left for the specialist team, so the crew does not bag it.
  if (spot.isHazard) {
    return 0;
  }
  return spot.amount === null ? BAGS_IF_UNKNOWN : BAGS_FOR_AMOUNT[spot.amount];
}

/** Nearest-neighbour from `from` through `spots`; on ties the earlier spot wins, and callers pass spots in priority order. */
function nearestOrder(spots: readonly MissionSpot[], from: LatLng | null): MissionSpot[] {
  const left = [...spots];
  const ordered: MissionSpot[] = [];
  let here = from;
  while (left.length > 0) {
    let bestIndex = 0;
    if (here) {
      const origin = here;
      left.forEach((spot, index) => {
        if (distanceMeters(origin, spot) < distanceMeters(origin, left[bestIndex])) {
          bestIndex = index;
        }
      });
    }
    const [next] = left.splice(bestIndex, 1);
    ordered.push(next);
    here = next;
  }
  return ordered;
}

function point(value: LatLng): string {
  return `${value.lat.toFixed(6)},${value.lng.toFixed(6)}`;
}

/** Splits the route into phone-friendly Google Maps links of at most MAPS_STOPS_PER_LINK stops. */
export function mapsLinks(stops: readonly LatLng[], start: LatLng | null): string[] {
  const links: string[] = [];
  for (let first = 0; first < stops.length; first += MAPS_STOPS_PER_LINK) {
    const chunk = stops.slice(first, first + MAPS_STOPS_PER_LINK);
    const origin = first === 0 ? start : stops[first - 1];
    const params = new URLSearchParams({ api: "1", travelmode: "driving", destination: point(chunk[chunk.length - 1]) });
    // Without an origin, Maps starts from the phone's own location.
    if (origin) {
      params.set("origin", point(origin));
    }
    if (chunk.length > 1) {
      params.set("waypoints", chunk.slice(0, -1).map(point).join("|"));
    }
    links.push(`https://www.google.com/maps/dir/?${params.toString()}`);
  }
  return links;
}

/**
 * Plans one run: the highest-priority spots (up to MISSION_MAX_STOPS) within MISSION_RADIUS_M
 * of the start (or of the most urgent spot when the start is unknown), urgent ones (critical,
 * high) first, each group in nearest-next order.
 */
export function planMission(spots: readonly MissionSpot[], start: LatLng | null): MissionPlan {
  const byPriority = [...spots].sort((a, b) => b.priorityScore - a.priorityScore || a.id.localeCompare(b.id));
  const anchor = start ?? byPriority[0] ?? null;
  const inReach = byPriority.filter((spot) => anchor === null || distanceMeters(anchor, spot) <= MISSION_RADIUS_M);
  const chosen = inReach.slice(0, MISSION_MAX_STOPS);
  const urgent = nearestOrder(
    chosen.filter((spot) => URGENT.has(spot.priorityLevel)),
    start,
  );
  const rest = nearestOrder(
    chosen.filter((spot) => !URGENT.has(spot.priorityLevel)),
    urgent.at(-1) ?? start,
  );
  const route = [...urgent, ...rest];

  let previous: LatLng | null = start;
  const stops: MissionStop[] = route.map((spot) => {
    const legMeters = previous ? Math.round(distanceMeters(previous, spot)) : null;
    previous = spot;
    return { spot, legMeters, bags: bagsFor(spot) };
  });

  const bags = stops.reduce((sum, stop) => sum + stop.bags, 0);
  const types = new Set(route.flatMap((spot) => spot.wasteTypes));
  const hasHazard = route.some((spot) => spot.isHazard || spot.wasteTypes.includes("hazardous"));
  const kit = [
    { en: `Strong rubbish bags: about ${bags}`, ar: `أكياس نفايات متينة: نحو ${bags}` },
    ...BASE_KIT,
    ...(route.some((spot) => spot.amount === "large") ? [LARGE_LOAD_KIT] : []),
    ...[...types].sort().flatMap((type) => (KIT_BY_TYPE[type] ? [KIT_BY_TYPE[type]] : [])),
  ];

  return {
    stops,
    totalMeters: stops.reduce((sum, stop) => sum + (stop.legMeters ?? 0), 0),
    bags,
    hasUnknownAmount: route.some((spot) => spot.amount === null),
    people: Math.max(MIN_CREW, Math.ceil(bags / BAGS_PER_PERSON)),
    kit,
    safetySteps: hasHazard ? [...HAZARD_STEPS, ...GENERAL_STEPS] : GENERAL_STEPS,
    hasHazard,
    mapsLinks: mapsLinks(route, start),
    leftOut: inReach.length - chosen.length,
    outOfRange: spots.length - inReach.length,
    hasStart: start !== null,
  };
}
