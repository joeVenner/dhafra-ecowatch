import { z } from "zod";
import { roundLatLng } from "@/lib/privacy/rounding";
import { AMOUNTS, ANIMAL_RISKS, PRIORITY_LEVELS, SPOT_STATUSES, WASTE_TYPES } from "@/lib/rules/types";

/**
 * Public spot data for the map (US-7). Built from the `public_spots` view, which
 * already rounds to 3 decimals; rounding again here means a view change can never
 * publish more precision than PUBLIC_LOCATION_DECIMALS. No people, photos or ids of people.
 */

export const PUBLIC_SPOT_LIMIT = 2000;

// No spot id: public data must not offer a stable key for tracking or probing other routes.
export const publicSpotSchema = z.object({
  status: z.enum(SPOT_STATUSES),
  wasteTypes: z.array(z.enum(WASTE_TYPES)),
  amount: z.enum(AMOUNTS).nullable(),
  animalRisk: z.enum(ANIMAL_RISKS).nullable(),
  priorityLevel: z.enum(PRIORITY_LEVELS),
  reportCount: z.number().int(),
  lat: z.number(),
  lng: z.number(),
  firstReportedAt: z.string(),
  cleanedAt: z.string().nullable(),
  kgRemoved: z.number().nonnegative().nullable(),
  bagsFilled: z.number().int().nonnegative().nullable(),
  /** Generated sample history for the demo, not a real report (see docs/decisions.md). */
  isSample: z.boolean(),
});
export type PublicSpot = z.infer<typeof publicSpotSchema>;

export const publicSpotsResponseSchema = z.object({ spots: z.array(publicSpotSchema) });

export interface PublicSpotRow {
  readonly id: string;
  readonly status: string;
  readonly waste_types: readonly string[] | null;
  readonly amount: string | null;
  readonly animal_risk: string | null;
  readonly priority_level: string;
  readonly report_count: number;
  readonly lat: number | string;
  readonly lng: number | string;
  readonly first_reported_at: string;
  readonly cleaned_at: string | null;
  readonly kg_removed: number | string | null;
  readonly bags_filled: number | null;
  readonly is_demo?: boolean | null;
}

/** Columns read from `public_spots`; shared by the map, insights and export routes. */
export const PUBLIC_SPOT_COLUMNS =
  "id, status, waste_types, amount, animal_risk, priority_level, report_count, lat, lng, first_reported_at, cleaned_at, kg_removed, bags_filled, is_demo";

/** Maps view rows to public spots, dropping flagged or malformed rows. */
export function toPublicSpots(rows: readonly PublicSpotRow[], decimals: number): readonly PublicSpot[] {
  const spots: PublicSpot[] = [];
  for (const row of rows) {
    if (row.status === "flagged") {
      continue;
    }
    const lat = Number(row.lat);
    const lng = Number(row.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      continue;
    }
    let rounded;
    try {
      rounded = roundLatLng({ lat, lng }, decimals);
    } catch {
      continue;
    }
    const parsed = publicSpotSchema.safeParse({
      status: row.status,
      wasteTypes: row.waste_types ?? [],
      amount: row.amount,
      animalRisk: row.animal_risk,
      priorityLevel: row.priority_level,
      reportCount: row.report_count,
      lat: rounded.lat,
      lng: rounded.lng,
      firstReportedAt: row.first_reported_at,
      cleanedAt: row.cleaned_at,
      kgRemoved: row.kg_removed === null ? null : Number(row.kg_removed),
      bagsFilled: row.bags_filled,
      isSample: row.is_demo === true,
    });
    if (parsed.success) {
      spots.push(parsed.data);
    }
  }
  return spots;
}

export interface SpotSummary {
  readonly open: number;
  readonly inProgress: number;
  readonly cleaned: number;
  readonly reports: number;
}

/** Headline counts shown above the map. */
export function summarise(spots: readonly PublicSpot[]): SpotSummary {
  let open = 0;
  let inProgress = 0;
  let cleaned = 0;
  let reports = 0;
  for (const spot of spots) {
    reports += spot.reportCount;
    if (spot.status === "cleaned") {
      cleaned += 1;
    } else if (spot.status === "open") {
      open += 1;
    } else {
      inProgress += 1;
    }
  }
  return { open, inProgress, cleaned, reports };
}

/**
 * Public responses carry dates, not times: a minute-precise time on a single-report spot,
 * with a ~110 m location, could tell someone who saw a person there that they reported it.
 * Server-side aggregates (median time to clean-up) still use the full timestamps.
 */
export function withPublicDates(spot: PublicSpot): PublicSpot {
  const day = (value: string) => (Number.isNaN(Date.parse(value)) ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10));
  return { ...spot, firstReportedAt: day(spot.firstReportedAt), cleanedAt: spot.cleanedAt === null ? null : day(spot.cleanedAt) };
}
