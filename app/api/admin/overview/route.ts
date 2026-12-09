import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { toActivity, type AuditRow, type OverviewResponse } from "@/lib/admin/overview";
import { ADMIN_ROLES } from "@/lib/auth/roles";
import { requireCaller } from "@/lib/server/auth";
import { serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";
import { emailForViewer } from "@/lib/admin/test-accounts";
import { viewerOf } from "@/lib/server/test-login-viewer";

const ACTIVITY_LIMIT = 25;

/** GET /api/admin/overview: live totals and the latest audited changes. Admins only. */
export async function GET(request: Request): Promise<Response> {
  try {
    await connection();
    const access = await requireCaller(request, ADMIN_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const db = getAdminClient();
    const countSpots = (statuses: readonly string[]) => db.from("spots").select("id", { count: "exact", head: true }).in("status", [...statuses]);
    const today = new Date().toISOString().slice(0, 10);

    const [open, inProgress, cleaned, flagged, needsReview, reports, staff, aiUsage, audit] = await Promise.all([
      countSpots(["open"]),
      countSpots(["claimed", "pending_review"]),
      countSpots(["cleaned"]),
      countSpots(["flagged"]),
      db.from("spots").select("id", { count: "exact", head: true }).eq("needs_review", true).in("status", ["open", "claimed", "pending_review"]),
      db.from("reports").select("id", { count: "exact", head: true }).not("spot_id", "is", null),
      db.from("profiles").select("id", { count: "exact", head: true }).in("role", ["responder", "supervisor", "admin"]).eq("is_disabled", false),
      db.from("ai_usage_daily").select("calls").eq("day", today).maybeSingle(),
      db.from("audit_events").select("id, spot_id, actor_id, subject_id, from_status, to_status, created_at").order("id", { ascending: false }).limit(ACTIVITY_LIMIT),
    ]);
    const failed = [open, inProgress, cleaned, flagged, needsReview, reports, staff, aiUsage, audit].find((result) => result.error);
    if (failed?.error) {
      return serverError("GET /api/admin/overview", failed.error);
    }

    // Look up emails only for the people who appear in the feed.
    const auditRows = (audit.data ?? []) as AuditRow[];
    const ids = [...new Set(auditRows.flatMap((row) => [row.actor_id, row.subject_id]).filter((id): id is string => id !== null))];
    const emails = ids.length > 0 ? await db.rpc("admin_emails_for", { p_ids: ids }) : { data: [], error: null };
    if (emails.error) {
      return serverError("GET /api/admin/overview emails", emails.error);
    }
    const viewer = viewerOf(access.caller);
    const emailsById = new Map(((emails.data ?? []) as { id: string; email: string | null }[]).map((row) => [row.id, emailForViewer(row.email, viewer)]));
    const body: OverviewResponse = {
      totals: {
        openSpots: open.count ?? 0,
        inProgressSpots: inProgress.count ?? 0,
        cleanedSpots: cleaned.count ?? 0,
        flaggedSpots: flagged.count ?? 0,
        needsReview: needsReview.count ?? 0,
        reports: reports.count ?? 0,
        activeStaff: staff.count ?? 0,
        aiCallsToday: (aiUsage.data as { calls: number } | null)?.calls ?? 0,
      },
      activity: toActivity(auditRows, emailsById),
    };
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/admin/overview", error);
  }
}
