import { WASTE_TYPES, type SpotStatus, type WasteType } from "./types";

/**
 * Duplicate merge (spec section 8.7, US-4).
 * The database finds nearby spots with PostGIS ST_DWithin and returns their distances;
 * this module decides which one, if any, a new report joins.
 */

export interface DedupCandidate {
  readonly id: string;
  readonly status: SpotStatus;
  readonly wasteTypes: readonly WasteType[];
  readonly distanceM: number;
}

/** Only spots still being worked on can absorb a new report. */
const MERGEABLE_STATUSES: ReadonlySet<SpotStatus> = new Set(["open", "claimed"]);

function sharesWasteType(a: readonly WasteType[], b: readonly WasteType[]): boolean {
  return a.some((type) => b.includes(type));
}

/**
 * Returns the nearest mergeable spot within the radius that shares at least one
 * waste type, or null to create a new spot. The radius boundary is inclusive.
 */
export function selectDedupTarget(
  candidates: readonly DedupCandidate[],
  reportWasteTypes: readonly WasteType[],
  radiusM: number,
): DedupCandidate | null {
  if (reportWasteTypes.length === 0) {
    return null;
  }
  const eligible = candidates.filter(
    (spot) =>
      MERGEABLE_STATUSES.has(spot.status) &&
      Number.isFinite(spot.distanceM) &&
      spot.distanceM >= 0 &&
      spot.distanceM <= radiusM &&
      sharesWasteType(spot.wasteTypes, reportWasteTypes),
  );
  if (eligible.length === 0) {
    return null;
  }
  // Ties on distance break on id, so the result never depends on database row order.
  return eligible.reduce((nearest, spot) =>
    spot.distanceM < nearest.distanceM || (spot.distanceM === nearest.distanceM && spot.id < nearest.id)
      ? spot
      : nearest,
  );
}

/** Union of waste types in the canonical schema order, without duplicates. */
export function mergeWasteTypes(
  existing: readonly WasteType[],
  incoming: readonly WasteType[],
): readonly WasteType[] {
  const present = new Set<WasteType>([...existing, ...incoming]);
  return WASTE_TYPES.filter((type) => present.has(type));
}
