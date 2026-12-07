import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { fetchPublicSpots } from "@/lib/public/fetch-public-spots";
import { withPublicDates } from "@/lib/public/spots";
import { serverError } from "@/lib/server/http";

/**
 * GET /api/spots/public: rounded locations for the public map. No sign-in.
 * Reads only the `public_spots` view (rounded, no people, no photos). The CDN caches it
 * for a minute, which also absorbs bursts of anonymous traffic.
 */
export async function GET(): Promise<Response> {
  try {
    // Live data: never prerender this at build time.
    await connection();
    const spots = await fetchPublicSpots();
    return Response.json(
      { spots: spots.map(withPublicDates) },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/spots/public", error);
  }
}
