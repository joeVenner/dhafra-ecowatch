import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { PUBLIC_SPOT_LIMIT, toPublicSpots, type PublicSpotRow } from "@/lib/public/spots";
import { getServerConfig } from "@/lib/server/config";
import { serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/spots/public: rounded locations for the public map. No sign-in.
 * Reads only the `public_spots` view (rounded, no people, no photos). The CDN caches it
 * for a minute, which also absorbs bursts of anonymous traffic.
 */
export async function GET(): Promise<Response> {
  try {
    // Live data: never prerender this at build time.
    await connection();
    const { data, error } = await getAdminClient()
      .from("public_spots")
      .select("id, status, waste_types, amount, animal_risk, priority_level, report_count, lat, lng, first_reported_at, cleaned_at")
      .order("first_reported_at", { ascending: false })
      .limit(PUBLIC_SPOT_LIMIT);
    if (error) {
      return serverError("public spots", error);
    }
    const spots = toPublicSpots((data ?? []) as PublicSpotRow[], getServerConfig().publicLocationDecimals);
    return Response.json({ spots }, {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
          "X-Content-Type-Options": "nosniff",
        },
      });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/spots/public", error);
  }
}
