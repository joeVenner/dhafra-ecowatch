import "server-only";
import { getServerConfig } from "@/lib/server/config";
import { createTtlCache } from "@/lib/server/ttl-cache";
import { getAdminClient } from "@/lib/supabase/admin";
import { PUBLIC_SPOT_COLUMNS, PUBLIC_SPOT_LIMIT, toPublicSpots, type PublicSpot, type PublicSpotRow } from "./spots";

const cache = createTtlCache(loadPublicSpots, () => getServerConfig().publicCacheSeconds * 1000);

/** Public spots, cached per instance for PUBLIC_CACHE_SECONDS (unauthenticated callers). */
export function fetchPublicSpots(): Promise<readonly PublicSpot[]> {
  return cache.get();
}

/**
 * Reads public spots (rounded, no people, no photos) from the `public_spots` view, newest
 * first. Every public route goes through here, so none can publish more than the map does.
 */
async function loadPublicSpots(): Promise<readonly PublicSpot[]> {
  const { data, error } = await getAdminClient()
    .from("public_spots")
    .select(PUBLIC_SPOT_COLUMNS)
    .order("first_reported_at", { ascending: false })
    .limit(PUBLIC_SPOT_LIMIT);
  if (error) {
    throw new Error(`public spots query failed: ${error.message}`);
  }
  return toPublicSpots((data ?? []) as PublicSpotRow[], getServerConfig().publicLocationDecimals);
}
