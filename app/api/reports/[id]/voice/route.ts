import { z } from "zod";
import { AiError, type AiCallMeta } from "@/lib/ai/client";
import { PROMPT_VERSION } from "@/lib/ai/prompts";
import { getAiClient } from "@/lib/server/ai";
import { requireCaller } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import { apiError, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";
import { redactContactDetails } from "@/lib/voice/redact";
import { MAX_VOICE_BYTES, parseVoiceForm, voiceExtension } from "@/lib/voice/voice-form";

/** Two AI calls (transcribe, translate) of up to 30 s each, plus storage. */
export const maxDuration = 75;

const MAX_BODY_BYTES = MAX_VOICE_BYTES + 16 * 1024;
const MAX_TRANSCRIPT_CHARS = 2000;
/** Paid transcriptions per report, including empty ones: a retry, but no endless silence. */
const MAX_VOICE_ATTEMPTS_PER_REPORT = 2;

/** Usage record only: the transcript itself lives on the report, not duplicated here. */
async function recordUsage(reportId: string, kind: "transcribe" | "translate", meta: AiCallMeta, output: Record<string, unknown>): Promise<void> {
  const { error } = await getAdminClient().from("ai_analyses").insert({
    report_id: reportId,
    kind,
    model: meta.model,
    prompt_version: PROMPT_VERSION,
    output,
    latency_ms: meta.latencyMs,
    input_tokens: meta.inputTokens,
    output_tokens: meta.outputTokens,
  });
  if (error) {
    console.error(`[api] failed to store ${kind} usage`, error);
  }
}

/**
 * POST /api/reports/[id]/voice: the reporter adds one voice note to their own report (US-3).
 * The audio is transcribed and translated in memory. It is stored only if the reporter
 * ticked "keep my voice"; otherwise it is never written anywhere.
 */
export async function POST(request: Request, context: RouteContext<"/api/reports/[id]/voice">): Promise<Response> {
  try {
    const access = await requireCaller(request);
    if (!access.ok) {
      return access.response;
    }
    const { caller } = access;
    const { id } = await context.params;
    if (!z.uuid().safeParse(id).success) {
      return apiError("not_found");
    }
    const contentLength = Number(request.headers.get("content-length"));
    if (!Number.isFinite(contentLength) || contentLength <= 0 || contentLength > MAX_BODY_BYTES) {
      return apiError("invalid_request", "body_size");
    }

    const admin = getAdminClient();
    // Someone else's report looks the same as a missing one.
    const { data: report, error: reportError } = await admin
      .from("reports")
      .select("id, transcript_original")
      .eq("id", id)
      .eq("reporter_id", caller.userId)
      .maybeSingle();
    if (reportError) {
      return serverError("load report for voice", reportError);
    }
    if (!report) {
      return apiError("not_found");
    }
    if (report.transcript_original !== null) {
      return apiError("conflict", "voice_exists");
    }

    const form = await request.formData().catch(() => null);
    if (!form) {
      return apiError("invalid_request", "malformed_form");
    }
    const parsed = await parseVoiceForm(form);
    if (!parsed.ok) {
      return apiError("invalid_request", parsed.problem);
    }
    const voice = parsed.value;

    const { count: attempts, error: attemptsError } = await admin
      .from("ai_analyses")
      .select("id", { count: "exact", head: true })
      .eq("report_id", id)
      .eq("kind", "transcribe");
    if (attemptsError) {
      return serverError("count voice attempts", attemptsError);
    }
    if ((attempts ?? 0) >= MAX_VOICE_ATTEMPTS_PER_REPORT) {
      return apiError("rate_limited", "voice_attempts");
    }

    const config = getServerConfig();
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

    const ai = getAiClient();
    let transcription;
    try {
      transcription = await ai.transcribe({ audio: voice.audio, mimeType: voice.mimeType });
    } catch (error) {
      if (error instanceof AiError) {
        console.error(`[api] transcription failed (${error.code})`, error.cause);
        return apiError("ai_unavailable");
      }
      throw error;
    }
    // Record the paid call now, so empty or failed attempts count towards the per-report cap.
    await recordUsage(id, "transcribe", transcription.meta, { language: transcription.output.language, chars: transcription.output.text.length });
    const original = redactContactDetails(transcription.output.text.trim().slice(0, MAX_TRANSCRIPT_CHARS));
    if (original === "") {
      return apiError("invalid_request", "no_speech");
    }

    // A failed translation still keeps the transcript: responders can read the original.
    let translation = null;
    try {
      translation = await ai.extractVoiceSlots({ transcript: original });
      await recordUsage(id, "translate", translation.meta, { chars_en: translation.output.text_en.length, chars_ar: translation.output.text_ar.length });
    } catch (error) {
      console.error("[api] voice translation failed", error instanceof AiError ? error.code : error);
    }

    let keepVoice = false;
    const audioPath = `voice/${id}.${voiceExtension(voice.mimeType)}`;
    if (voice.keepVoice) {
      const { error: uploadError } = await admin.storage.from("audio").upload(audioPath, voice.audio, { contentType: voice.mimeType, upsert: false });
      if (uploadError) {
        console.error("[api] failed to keep voice audio", uploadError);
      } else {
        keepVoice = true;
      }
    }

    const transcript = {
      language: transcription.output.language,
      original,
      en: redactContactDetails(translation?.output.text_en.trim() ?? "") || null,
      ar: redactContactDetails(translation?.output.text_ar.trim() ?? "") || null,
    };
    // Conditional on no transcript yet, so two uploads at once cannot both write.
    const { data: updated, error: updateError } = await admin
      .from("reports")
      .update({
        voice_language: transcript.language,
        transcript_original: transcript.original,
        transcript_en: transcript.en,
        transcript_ar: transcript.ar,
        keep_voice: keepVoice,
      })
      .eq("id", id)
      .is("transcript_original", null)
      .select("id");
    const isStored = !updateError && updated !== null && updated.length > 0;
    // Failed, or lost a race with another upload: do not leave this upload's audio behind.
    if (!isStored && keepVoice) {
      await admin.storage.from("audio").remove([audioPath]);
    }
    if (updateError) {
      return serverError("store transcript", updateError);
    }
    if (!isStored) {
      return apiError("conflict", "voice_exists");
    }

    return Response.json({ transcript, keptVoice: keepVoice });
  } catch (error) {
    return serverError("POST /api/reports/[id]/voice", error);
  }
}
