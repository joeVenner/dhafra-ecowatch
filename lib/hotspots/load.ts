import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { findPatterns, type PatternSpot, type Patterns } from "@/lib/hotspots/patterns";
import { AMOUNTS, ANIMAL_RISKS, SPOT_STATUSES, WASTE_TYPES } from "@/lib/rules/types";
import { getServerConfig } from "@/lib/server/config";
import { createTtlCache, type TtlCache } from "@/lib/server/ttl-cache";

/** Far above pilot volume; past it, the newest spots are used. */
export const PATTERN_ROW_LIMIT = 2000;

const rowSchema = z.object({
  lat: z.coerce.number(),
  lng: z.coerce.number(),
  status: z.enum(SPOT_STATUSES),
  waste_types: z.array(z.enum(WASTE_TYPES)).nullable(),
  animal_risk: z.enum(ANIMAL_RISKS).nullable(),
  amount: z.enum(AMOUNTS).nullable(),
  report_count: z.number().int(),
  first_reported_at: z.iso.datetime({ offset: true }),
  cleaned_at: z.iso.datetime({ offset: true }).nullable(),
  is_demo: z.boolean(),
});

/**
 * Patterns from the rounded public view (about 110 m), never exact locations, cached per
 * instance like the public totals: one 2000-row grouping per window however often staff ask
 * (security audit 2026-12-09). Malformed rows are skipped.
 */
export async function loadPatterns(admin: SupabaseClient): Promise<Patterns> {
  return findPatterns(await loadPatternSpots(admin));
}

/** The rounded spots behind the patterns, also used by "Ask the data". Cached per instance. */
export function loadPatternSpots(admin: SupabaseClient): Promise<readonly PatternSpot[]> {
  cache ??= createTtlCache(() => readSpots(admin), () => getServerConfig().publicCacheSeconds * 1000);
  return cache.get();
}

let cache: TtlCache<readonly PatternSpot[]> | null = null;

async function readSpots(admin: SupabaseClient): Promise<readonly PatternSpot[]> {
  const { data, error } = await admin
    .from("public_spots")
    .select("lat, lng, status, waste_types, animal_risk, amount, report_count, first_reported_at, cleaned_at, is_demo")
    .order("first_reported_at", { ascending: false })
    .limit(PATTERN_ROW_LIMIT);
  if (error) {
    throw new Error(`patterns query failed: ${error.message}`);
  }
  const spots = (data ?? []).flatMap((row) => {
    const parsed = rowSchema.safeParse(row);
    if (!parsed.success) {
      return [];
    }
    const spot = parsed.data;
    return [
      {
        lat: spot.lat,
        lng: spot.lng,
        status: spot.status,
        wasteTypes: spot.waste_types ?? [],
        animalRisk: spot.animal_risk,
        reportCount: spot.report_count,
        firstReportedAt: spot.first_reported_at,
        cleanedAt: spot.cleaned_at,
        isSample: spot.is_demo,
      },
    ];
  });
  return spots;
}
