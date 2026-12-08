import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { REVIEW_ROLES, WORKER_ROLES } from "@/lib/auth/roles";
import { buildWorklist, type SpotRow } from "@/lib/responders/worklist";
import { requireCaller } from "@/lib/server/auth";
import { apiError, serverError } from "@/lib/server/http";
import { SPOT_STATUSES } from "@/lib/rules/types";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  spotDetailSchema,
  SPOT_DETAIL_CLEANUP_LIMIT,
  SPOT_DETAIL_REPORT_LIMIT,
  SPOT_DETAIL_TIMELINE_LIMIT,
  type SpotCleanup,
  type SpotDetail,
  type SpotReport,
} from "@/lib/work/spot-detail";
import {
  canOpenSpot,
  newestByKey,
  toAiDescription,
  toConfirmedLabels,
  toSpotCleanup,
  toTimeline,
  type AuditRow,
  type CleanupRow,
} from "@/lib/work/spot-detail-mapping";

/** Signed photo links last as long as the worklist's; the page reloads before they expire. */
const PHOTO_URL_TTL_S = 15 * 60;
const uuidSchema = z.uuid();
/** Exact coordinates and signed links: never stored by a browser or shared cache (errors included). */
const NO_STORE = "private, no-store";
/** At most a few analyses and label events exist per report; the cap only guards against surprises. */
const ROWS_PER_REPORT_CAP = 4;

const SPOT_FIELDS =
  "id, status, waste_types, amount, animal_risk, priority_level, priority_score, priority_reasons, is_hazard, needs_review, report_count, first_reported_at, last_reported_at, claimed_by, assigned_to, is_demo";

interface DetailRow {
  readonly lat: number;
  readonly lng: number;
}

interface ReportRow {
  readonly id: string;
  readonly photo_path: string;
  readonly captured_at: string;
  readonly gps_accuracy_m: number | string;
  readonly transcript_original: string | null;
  readonly transcript_en: string | null;
  readonly transcript_ar: string | null;
}

interface AnalysisRow {
  readonly report_id: string | null;
  readonly model: string;
  readonly output: unknown;
}

interface LabelRow {
  readonly report_id: string | null;
  readonly human_labels: unknown;
}

/**
 * GET /api/work/spots/[id]: one spot in full for workers, with exact coordinates, recent
 * reports (signed photos, stored AI description, what the reporter confirmed, voice notes),
 * clean-up attempts and status history. Unknown ids and spots the caller may not open both
 * answer 404, so the route does not reveal which ids exist. Nothing is ever cached.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/work/spots/[id]">): Promise<Response> {
  const response = await spotDetailResponse(request, ctx);
  response.headers.set("Cache-Control", NO_STORE);
  return response;
}

async function spotDetailResponse(request: Request, ctx: RouteContext<"/api/work/spots/[id]">): Promise<Response> {
  try {
    const access = await requireCaller(request, WORKER_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const { caller } = access;
    const { id } = await ctx.params;
    if (!uuidSchema.safeParse(id).success) {
      return apiError("not_found");
    }

    const admin = getAdminClient();
    const { data: spotRow, error: spotError } = await admin.from("spots").select(SPOT_FIELDS).eq("id", id).maybeSingle();
    if (spotError) {
      return serverError("spot detail spot", spotError);
    }
    if (!spotRow || !canOpenSpot(spotRow.status, caller.role)) {
      return apiError("not_found");
    }

    const [details, reports, cleanups, audit] = await Promise.all([
      admin.rpc("worklist_details", { spot_ids: [id] }),
      admin
        .from("reports")
        .select("id, photo_path, captured_at, gps_accuracy_m, transcript_original, transcript_en, transcript_ar")
        .eq("spot_id", id)
        .order("created_at", { ascending: false })
        .limit(SPOT_DETAIL_REPORT_LIMIT + 1),
      admin
        .from("cleanups")
        .select("id, created_at, after_photo_path, ai_verdict, human_verdict, kg_removed, bags_filled")
        .eq("spot_id", id)
        .order("created_at", { ascending: false })
        .limit(SPOT_DETAIL_CLEANUP_LIMIT),
      admin
        .from("audit_events")
        .select("created_at, from_status, to_status")
        .eq("spot_id", id)
        // Status changes only: assignment rows carry user ids in these columns.
        .in("to_status", [...SPOT_STATUSES])
        // Several changes can share a timestamp; the id keeps their real order.
        .order("id", { ascending: false })
        .limit(SPOT_DETAIL_TIMELINE_LIMIT),
    ]);
    for (const [name, result] of [["details", details], ["reports", reports], ["cleanups", cleanups], ["audit", audit]] as const) {
      if (result.error) {
        return serverError(`spot detail ${name}`, result.error);
      }
    }
    const coordinates = ((details.data ?? []) as DetailRow[])[0];
    if (!coordinates) {
      return serverError("spot detail", new Error(`no coordinates for spot ${id}`));
    }
    const allReportRows = (reports.data ?? []) as ReportRow[];
    const reportRows = allReportRows.slice(0, SPOT_DETAIL_REPORT_LIMIT);
    const cleanupRows = (cleanups.data ?? []) as CleanupRow[];
    const reportIds = reportRows.map((row) => row.id);

    // Stored output only: opening a spot never calls a model.
    const [analyses, labels] =
      reportIds.length === 0
        ? [{ data: [], error: null }, { data: [], error: null }]
        : await Promise.all([
            admin
              .from("ai_analyses")
              .select("report_id, model, output")
              .in("report_id", reportIds)
              .eq("kind", "vision")
              .order("created_at", { ascending: false })
              .limit(reportIds.length * ROWS_PER_REPORT_CAP),
            admin
              .from("label_events")
              .select("report_id, human_labels")
              .in("report_id", reportIds)
              .order("created_at", { ascending: false })
              .limit(reportIds.length * ROWS_PER_REPORT_CAP),
          ]);
    // Descriptions and labels help but are not essential: log and carry on without them.
    if (analyses.error) {
      console.error("[api] spot detail analyses failed", analyses.error);
    }
    if (labels.error) {
      console.error("[api] spot detail labels failed", labels.error);
    }
    const analysisByReport = newestByKey((analyses.data ?? []) as AnalysisRow[], (row) => row.report_id);
    const labelByReport = newestByKey((labels.data ?? []) as LabelRow[], (row) => row.report_id);

    const paths = [...reportRows.map((row) => row.photo_path), ...cleanupRows.map((row) => row.after_photo_path)];
    const urlByPath = new Map<string, string>();
    if (paths.length > 0) {
      const { data: signed, error: signError } = await admin.storage.from("photos").createSignedUrls(paths, PHOTO_URL_TTL_S);
      if (signError) {
        console.error("[api] spot detail photo signing failed", signError);
      } else {
        for (const item of signed ?? []) {
          if (item.path && item.signedUrl) {
            urlByPath.set(item.path, item.signedUrl);
          }
        }
      }
    }

    const newestPhotoUrl = reportRows[0] ? (urlByPath.get(reportRows[0].photo_path) ?? null) : null;
    const { spots } = buildWorklist(
      [spotRow as SpotRow],
      new Map([[id, { lat: coordinates.lat, lng: coordinates.lng }]]),
      newestPhotoUrl ? new Map([[id, newestPhotoUrl]]) : new Map(),
      caller.userId,
      REVIEW_ROLES.includes(caller.role),
    );
    const entry = spots[0];
    if (!entry) {
      return serverError("spot detail", new Error(`spot ${id} failed validation`));
    }

    const reportItems: SpotReport[] = reportRows.map((row) => {
      const analysis = analysisByReport.get(row.id);
      const label = labelByReport.get(row.id);
      return {
        id: row.id,
        capturedAt: row.captured_at,
        gpsAccuracyM: Number(row.gps_accuracy_m),
        photoUrl: urlByPath.get(row.photo_path) ?? null,
        ai: analysis ? toAiDescription(analysis.model, analysis.output) : null,
        confirmed: label ? toConfirmedLabels(label.human_labels) : null,
        voiceNote: row.transcript_original ? { original: row.transcript_original, en: row.transcript_en, ar: row.transcript_ar } : null,
      };
    });
    const cleanupItems: SpotCleanup[] = cleanupRows.map((row) => toSpotCleanup(row, urlByPath.get(row.after_photo_path) ?? null));

    const body: SpotDetail = {
      spot: { ...entry, voiceNote: reportItems.find((report) => report.voiceNote)?.voiceNote ?? null, isSample: spotRow.is_demo === true, lastReportedAt: spotRow.last_reported_at },
      reports: reportItems,
      hasMoreReports: allReportRows.length > SPOT_DETAIL_REPORT_LIMIT,
      cleanups: cleanupItems,
      timeline: [...toTimeline((audit.data ?? []) as AuditRow[])],
    };
    // Parsed against the allow-list, so a field added to a shared type cannot slip out unnoticed.
    return Response.json(spotDetailSchema.parse(body));
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/work/spots/[id]", error);
  }
}
