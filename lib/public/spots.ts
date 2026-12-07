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
}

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
