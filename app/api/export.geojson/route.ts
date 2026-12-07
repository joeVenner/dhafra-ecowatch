import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { toGeoJson } from "@/lib/export/format";
import { exportHeaders } from "@/lib/export/headers";
import { fetchPublicSpots } from "@/lib/public/fetch-public-spots";
import { serverError } from "@/lib/server/http";

/** GET /api/export.geojson: anonymised spot-level export (US-8). No sign-in, no personal data. */
export async function GET(): Promise<Response> {
  try {
    await connection();
    return new Response(JSON.stringify(toGeoJson(await fetchPublicSpots())), {
      headers: exportHeaders("application/geo+json; charset=utf-8", "geojson", new Date()),
    });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/export.geojson", error);
  }
}
