import { unstable_rethrow } from "next/navigation";
import { MY_REPORTS_LIMIT, toMyReports, type MyReportRow } from "@/lib/me/reports";
import { requireCaller } from "@/lib/server/auth";
import { serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/me/reports: the caller's own confirmed reports (newest first) and the status
 * of each spot. Never another user's; no coordinates or photos.
 */
export async function GET(request: Request): Promise<Response> {
  try {
    const access = await requireCaller(request);
    if (!access.ok) {
      return access.response;
    }
    const { caller } = access;
    const { data, error } = await getAdminClient()
      .from("reports")
      .select("created_at, spot:spots(status, waste_types, priority_level, report_count)")
      .eq("reporter_id", caller.userId)
      .not("spot_id", "is", null)
      .not("confirmed_at", "is", null)
      .order("created_at", { ascending: false })
      .limit(MY_REPORTS_LIMIT);
    if (error) {
      return serverError("GET /api/me/reports", error);
    }
    return Response.json(
      { reports: toMyReports((data ?? []) as unknown as MyReportRow[]) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/me/reports", error);
  }
}
