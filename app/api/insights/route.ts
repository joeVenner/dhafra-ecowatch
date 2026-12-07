import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { computeInsights, INSIGHTS_REPORT_LIMIT, type InsightReport, type Insights } from "@/lib/insights/aggregate";
import { fetchPublicSpots } from "@/lib/public/fetch-public-spots";
import { getServerConfig } from "@/lib/server/config";
import { serverError } from "@/lib/server/http";
import { createTtlCache } from "@/lib/server/ttl-cache";
import { getAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/insights: public aggregates for the insights page. No sign-in.
 * Spots come from the rounded public view; reports contribute only their time, UI
 * language and channel (never who, where or what was said). Flagged spots are excluded.
 * Computed at most once per PUBLIC_CACHE_SECONDS per instance. Totals stop at
 * PUBLIC_SPOT_LIMIT spots and INSIGHTS_REPORT_LIMIT reports, far above pilot volumes.
 */
async function loadInsights(): Promise<Insights> {
  const [spots, reportsResult] = await Promise.all([
    fetchPublicSpots(),
    getAdminClient()
      .from("reports")
      .select("created_at, ui_language, channel, spot:spots!inner(status)")
      .not("confirmed_at", "is", null)
      .neq("spot.status", "flagged")
      .order("created_at", { ascending: false })
      .limit(INSIGHTS_REPORT_LIMIT),
  ]);
  if (reportsResult.error) {
    throw new Error(`insights reports query failed: ${reportsResult.error.message}`);
  }
  const reports: InsightReport[] = (reportsResult.data ?? []).map((row) => ({
    createdAt: row.created_at as string,
    uiLanguage: row.ui_language as string | null,
    channel: row.channel as string,
  }));
  return computeInsights(spots, reports, new Date());
}

const cache = createTtlCache(loadInsights, () => getServerConfig().publicCacheSeconds * 1000);

export async function GET(): Promise<Response> {
  try {
    await connection();
    return Response.json(await cache.get(), {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/insights", error);
  }
}
