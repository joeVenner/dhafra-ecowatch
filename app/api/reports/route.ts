import { AiError } from "@/lib/ai/client";
import { PROMPT_VERSION } from "@/lib/ai/prompts";
import { MAX_IMAGE_BYTES, parseReportForm, toEwktPoint } from "@/lib/reports/parse-report-form";
import { aiPlausibilityAction, checkCapture } from "@/lib/rules/plausibility";
import { getAiClient } from "@/lib/server/ai";
import { requireCaller } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import { apiError, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

/** 30 s AI timeout plus one retry, plus upload and database time. */
export const maxDuration = 75;

/** Room for the text fields and multipart boundaries around the image. */
const MAX_BODY_BYTES = MAX_IMAGE_BYTES + 16 * 1024;

/**
 * POST /api/reports: a reporter submits a blurred photo with GPS and time.
 * Order matters: cheap checks first, the paid AI call next, and storage last,
 * so a rejected or failed report leaves nothing behind.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const access = await requireCaller(request);
    if (!access.ok) {
      return access.response;
    }
    const { caller } = access;

    // Reject oversized bodies before buffering them; Next.js route handlers have no limit of their own.
    const contentLength = Number(request.headers.get("content-length"));
    if (!Number.isFinite(contentLength) || contentLength <= 0 || contentLength > MAX_BODY_BYTES) {
      return apiError("invalid_request", "body_size");
    }
    const form = await request.formData().catch(() => null);
    if (!form) {
      return apiError("invalid_request", "malformed_form");
    }
    const parsed = await parseReportForm(form);
    if (!parsed.ok) {
      return apiError("invalid_request", parsed.problems.join("; "));
    }
    const submission = parsed.value;
    const config = getServerConfig();

    const capture = checkCapture(
      {
        capturedAt: submission.capturedAt,
        receivedAt: new Date(),
        location: submission.location,
        gpsAccuracyM: submission.gpsAccuracyM,
      },
      { maxCaptureAgeS: config.maxCaptureAgeS, maxGpsAccuracyM: config.maxGpsAccuracyM },
    );
    if (!capture.ok) {
      return apiError("retake_photo", capture.reason);
    }

    // Every paid AI attempt counts, whether or not a report is stored (security audit 2026-12-07).
    const admin = getAdminClient();
    const { data: reservation, error: reserveError } = await admin.rpc("reserve_ai_attempt", {
      p_user_id: caller.userId,
      p_hourly_limit: config.reportsPerUserPerHour,
      p_daily_cap: config.ai.dailyCallCap,
    });
    if (reserveError) {
      return serverError("reserve AI attempt", reserveError);
    }
    if (reservation === "user_limit") {
      return apiError("rate_limited");
    }
    if (reservation !== "ok") {
      return apiError("ai_unavailable");
    }

    let analysis;
    try {
      analysis = await getAiClient().analysePhoto({ imageJpeg: submission.imageJpeg, uiLanguage: submission.uiLanguage });
    } catch (error) {
      if (error instanceof AiError) {
        console.error(`[api] vision analysis failed (${error.code})`, error.cause);
        return apiError("ai_unavailable");
      }
      throw error;
    }

    const action = aiPlausibilityAction(analysis.output.plausibility, analysis.output.waste_present);
    if (action === "retake") {
      return apiError("retake_photo", analysis.output.plausibility);
    }

    const reportId = crypto.randomUUID();
    const photoPath = `reports/${reportId}.jpg`;
    const { error: uploadError } = await admin.storage
      .from("photos")
      .upload(photoPath, submission.imageJpeg, { contentType: "image/jpeg", upsert: false });
    if (uploadError) {
      return serverError("upload photo", uploadError);
    }

    const { error: insertError } = await admin.from("reports").insert({
      id: reportId,
      reporter_id: caller.userId,
      photo_path: photoPath,
      captured_at: submission.capturedAt.toISOString(),
      gps_accuracy_m: submission.gpsAccuracyM,
      location: toEwktPoint(submission.location),
      channel: submission.channel,
      ui_language: submission.uiLanguage,
    });
    if (insertError) {
      await admin.storage.from("photos").remove([photoPath]);
      return serverError("insert report", insertError);
    }

    const { error: analysisError } = await admin.from("ai_analyses").insert({
      report_id: reportId,
      kind: "vision",
      model: analysis.meta.model,
      prompt_version: PROMPT_VERSION,
      output: analysis.output,
      latency_ms: analysis.meta.latencyMs,
      input_tokens: analysis.meta.inputTokens,
      output_tokens: analysis.meta.outputTokens,
    });
    if (analysisError) {
      // The report is usable without the audit copy; log loudly rather than fail the reporter.
      console.error("[api] failed to store AI analysis", analysisError);
    }

    return Response.json(
      {
        reportId,
        analysis: analysis.output,
        needsReview: action === "accept_flagged",
        isDemo: config.isDemoMode,
      },
      { status: 201 },
    );
  } catch (error) {
    return serverError("POST /api/reports", error);
  }
}
