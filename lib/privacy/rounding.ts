import { isValidLatLng, type LatLng } from "@/lib/rules/geo";

/**
 * Location rounding for every public output (map, insights, export).
 * 3 decimals is about 110 m of latitude, enough to find an area but not a person's tent.
 */

export const DEFAULT_PUBLIC_DECIMALS = 3;
const MIN_DECIMALS = 0;
const MAX_PUBLIC_DECIMALS = 4;

/**
 * Rounds one coordinate. Decimals above 4 (about 11 m) are rejected, so a
 * misconfigured environment variable can never publish exact locations.
 * @throws RangeError when decimals is not an integer between 0 and 4.
 */
export function roundCoordinate(value: number, decimals: number = DEFAULT_PUBLIC_DECIMALS): number {
  if (!Number.isInteger(decimals) || decimals < MIN_DECIMALS || decimals > MAX_PUBLIC_DECIMALS) {
    throw new RangeError(`Public location decimals must be an integer from 0 to 4, got ${decimals}`);
  }
  if (!Number.isFinite(value)) {
    throw new RangeError("Coordinate must be a finite number");
  }
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  // Avoid "-0" in JSON and CSV output.
  return rounded === 0 ? 0 : rounded;
}

/** @throws RangeError when the point is outside valid latitude/longitude ranges. */
export function roundLatLng(point: LatLng, decimals: number = DEFAULT_PUBLIC_DECIMALS): LatLng {
  if (!isValidLatLng(point)) {
    throw new RangeError("Point is outside valid latitude/longitude ranges");
  }
  return { lat: roundCoordinate(point.lat, decimals), lng: roundCoordinate(point.lng, decimals) };
}
