import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { verifyAnalysisSchema } from "@/lib/ai/schemas";
import { AiError } from "@/lib/ai/client";
import { PROMPT_VERSION } from "@/lib/ai/prompts";
import { checkAfterPhotoDistance, checkSameLocation } from "@/lib/cleanups/decision";
import { parseCleanupForm } from "@/lib/cleanups/parse-cleanup-form";
import { MAX_IMAGE_BYTES } from "@/lib/reports/parse-report-form";
import { checkCapture } from "@/lib/rules/plausibility";
import { getAiClient } from "@/lib/server/ai";
import { getCaller, hasRole } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import { apiError, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

/** 30 s AI timeout plus one retry, plus downloads, upload and database time. */
export const maxDuration = 75;

const MAX_BODY_BYTES = MAX_IMAGE_BYTES + 16 * 1024;
const uuidSchema = z.uuid();

interface DetailRow {
  readonly lat: number;
  readonly lng: number;
  readonly photo_path: string | null;
}

/**
 * POST /api/spots/[id]/cleanups: the responder holding the claim sends a blurred after
 * photo. Cheap checks first (claim, capture time, distance), then the paid before/after
 * check, then storage. Moves the spot to pending_review for the human decision.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/spots/[id]/cleanups">): Promise<Response> {
  try {
    const caller = await getCaller(request);
    if (!caller) {
      return apiError("unauthorized");
    }
    if (!hasRole(caller, ["responder", "admin"])) {
      return apiError("forbidden");
    }
    const { id: spotId } = await ctx.params;
    if (!uuidSchema.safeParse(spotId).success) {
      return apiError("not_found");
    }
    const contentLength = Number(request.headers.get("content-length"));
    if (!Number.isFinite(contentLength) || contentLength <= 0 || contentLength > MAX_BODY_BYTES) {
      return apiError("invalid_request", "body_size");
    }
    const form = await request.formData().catch(() => null);
    if (!form) {
      return apiError("invalid_request", "malformed_form");
    }
    const parsed = await parseCleanupForm(form);
    if (!parsed.ok) {
      console.error("[api] cleanup form rejected", parsed.problems);
      return apiError("invalid_request", "invalid_form");
    }
    const submission = parsed.value;
    const config = getServerConfig();

    const capture = checkCapture(
      { capturedAt: submission.capturedAt, receivedAt: new Date(), location: submission.location, gpsAccuracyM: submission.gpsAccuracyM },
      { maxCaptureAgeS: config.maxCaptureAgeS, maxGpsAccuracyM: config.maxGpsAccuracyM },
    );
    if (!capture.ok) {
      return apiError("retake_photo", capture.reason);
    }

    const admin = getAdminClient();
    const { data: spot, error: spotError } = await admin.from("spots").select("status, claimed_by, waste_types").eq("id", spotId).maybeSingle();
    if (spotError) {
      return serverError("cleanup load spot", spotError);
    }
    if (!spot) {
      return apiError("not_found");
    }
    // Same answer for "missing" and "not your claim", checked before status, so other
    // responders learn nothing about a spot they do not hold.
    if (spot.claimed_by !== caller.userId) {
      return apiError("not_found");
    }
    if (spot.status !== "claimed") {
      return apiError("conflict", "wrong_status");
    }

    const { data: details, error: detailsError } = await admin.rpc("worklist_details", { spot_ids: [spotId] });
    if (detailsError) {
      return serverError("cleanup spot details", detailsError);
    }
    const detail = ((details ?? []) as DetailRow[])[0];
    if (!detail?.photo_path) {
      return serverError("cleanup before photo", new Error(`spot ${spotId} has no report photo`));
    }
    const distance = checkAfterPhotoDistance({ lat: detail.lat, lng: detail.lng }, submission.location, submission.gpsAccuracyM);
    if (!distance.ok) {
      return apiError("retake_photo", distance.reason);
    }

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

    const { data: before, error: downloadError } = await admin.storage.from("photos").download(detail.photo_path);
    if (downloadError || !before) {
      return serverError("cleanup download before photo", downloadError ?? new Error("empty download"));
    }

    let verification;
    try {
      verification = await getAiClient().verifyCleanup({
        beforeJpeg: new Uint8Array(await before.arrayBuffer()),
        afterJpeg: submission.imageJpeg,
        spotWasteTypes: (spot.waste_types ?? []) as string[],
      });
    } catch (error) {
      if (error instanceof AiError) {
        console.error(`[api] before/after check failed (${error.code})`, error.cause);
        return apiError("ai_unavailable");
      }
      throw error;
    }
    const sameLocation = checkSameLocation(verification.output.same_location_likely);
    if (!sameLocation.ok) {
      return apiError("retake_photo", sameLocation.reason);
    }

    const cleanupId = crypto.randomUUID();
    const afterPath = `cleanups/${cleanupId}.jpg`;
    const { error: uploadError } = await admin.storage
      .from("photos")
      .upload(afterPath, submission.imageJpeg, { contentType: "image/jpeg", upsert: false });
    if (uploadError) {
      return serverError("cleanup upload", uploadError);
    }

    const { data: isRecorded, error: recordError } = await admin.rpc("record_cleanup", {
      p_cleanup_id: cleanupId,
      p_spot_id: spotId,
      p_responder_id: caller.userId,
      p_after_photo_path: afterPath,
      p_ai_verdict: verification.output.verdict,
      p_ai_output: verification.output,
      p_kg_removed: submission.kgRemoved,
      p_bags_filled: submission.bagsFilled,
    });
    if (recordError || isRecorded !== true) {
      const { error: removeError } = await admin.storage.from("photos").remove([afterPath]);
      if (removeError) {
        console.error("[api] orphaned after photo; remove failed", { afterPath, removeError });
      }
      return recordError ? serverError("record_cleanup", recordError) : apiError("conflict", "changed_meanwhile");
    }

    const { error: analysisError } = await admin.from("ai_analyses").insert({
      cleanup_id: cleanupId,
      kind: "verify",
      model: verification.meta.model,
      prompt_version: PROMPT_VERSION,
      output: verification.output,
      latency_ms: verification.meta.latencyMs,
      input_tokens: verification.meta.inputTokens,
      output_tokens: verification.meta.outputTokens,
    });
    if (analysisError) {
      console.error("[api] failed to store verify analysis", { cleanupId, analysisError });
    }

    return Response.json({ cleanupId, analysis: verification.output, isDemo: config.isDemoMode }, { status: 201 });
  } catch (error) {
    return serverError("POST /api/spots/[id]/cleanups", error);
  }
}

const AFTER_PHOTO_URL_TTL_S = 15 * 60;

/**
 * GET /api/spots/[id]/cleanups: the caller's latest undecided clean-up on this spot, so a
 * responder who lost the review screen (reload, lost signal) can still decide it.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/spots/[id]/cleanups">): Promise<Response> {
  try {
    const caller = await getCaller(request);
    if (!caller) {
      return apiError("unauthorized");
    }
    if (!hasRole(caller, ["responder", "admin"])) {
      return apiError("forbidden");
    }
    const { id: spotId } = await ctx.params;
    if (!uuidSchema.safeParse(spotId).success) {
      return apiError("not_found");
    }
    const admin = getAdminClient();
    const { data: cleanup, error } = await admin
      .from("cleanups")
      .select("id, after_photo_path, ai_output")
      .eq("spot_id", spotId)
      .eq("responder_id", caller.userId)
      .is("decided_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      return serverError("pending cleanup load", error);
    }
    if (!cleanup) {
      return apiError("not_found");
    }
    const analysis = verifyAnalysisSchema.safeParse(cleanup.ai_output);
    if (!analysis.success) {
      return serverError("pending cleanup bad ai_output", analysis.error);
    }
    const { data: signed, error: signError } = await admin.storage
      .from("photos")
      .createSignedUrl(cleanup.after_photo_path as string, AFTER_PHOTO_URL_TTL_S);
    if (signError || !signed) {
      return serverError("pending cleanup sign", signError ?? new Error("no signed url"));
    }
    return Response.json({
      cleanupId: cleanup.id,
      analysis: analysis.data,
      isDemo: getServerConfig().isDemoMode,
      photoUrl: signed.signedUrl,
    });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/spots/[id]/cleanups", error);
  }
}
