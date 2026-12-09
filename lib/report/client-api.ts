import { z } from "zod";
import { visionAnalysisSchema, type VisionAnalysis } from "@/lib/ai/schemas";
import type { MessageKey } from "@/lib/i18n/messages";
import { PRIORITY_LEVELS, type Amount, type BilingualText, type PriorityLevel, type WasteType } from "@/lib/rules/types";

/** Typed browser calls to the report API, with errors mapped to translated messages. */

export interface CaptureMeta {
  readonly lat: number;
  readonly lng: number;
  readonly accuracyM: number;
  readonly capturedAt: Date;
  readonly uiLanguage: "ar" | "en";
}

export interface SubmitResult {
  readonly reportId: string;
  readonly analysis: VisionAnalysis;
  readonly needsReview: boolean;
  readonly isDemo: boolean;
}

export interface ConfirmInput {
  readonly wastePresent: boolean;
  readonly wasteTypes: readonly WasteType[];
  readonly amount: Amount;
  readonly useForTraining: boolean;
}

export interface ConfirmResult {
  readonly spotId: string | null;
  readonly merged: boolean;
  readonly reportCount?: number;
  readonly priority?: { readonly level: PriorityLevel; readonly reasons: readonly { readonly code: string; readonly text: BilingualText }[] };
  readonly isHazard?: boolean;
  readonly pointsAwarded: number;
}

const submitResultSchema = z.object({
  reportId: z.string(),
  analysis: visionAnalysisSchema,
  needsReview: z.boolean(),
  isDemo: z.boolean(),
});

const confirmResultSchema = z.object({
  spotId: z.string().nullable(),
  merged: z.boolean(),
  reportCount: z.number().int().optional(),
  priority: z
    .object({
      level: z.enum(PRIORITY_LEVELS),
      reasons: z.array(z.object({ code: z.string(), text: z.object({ en: z.string(), ar: z.string() }) })),
    })
    .optional(),
  isHazard: z.boolean().optional(),
  pointsAwarded: z.number(),
});

export class ReportApiError extends Error {
  constructor(readonly messageKey: MessageKey, readonly status: number) {
    super(`Report API error ${status}: ${messageKey}`);
    this.name = "ReportApiError";
  }
}

/** Maps a server error code (and optional detail) to the message shown to the user. */
export function messageForError(status: number, error: string | undefined, detail: string | undefined): MessageKey {
  if (error === "retake_photo") {
    switch (detail) {
      case "capture_too_old":
      case "capture_in_future":
      case "invalid_capture_time":
        return "errorTooOld";
      case "gps_missing":
      case "gps_inaccurate":
        return "errorGps";
      case "screen_or_print":
        return "errorScreen";
      case "too_blurry":
        return "errorBlurry";
      case "too_far_from_spot":
        return "errorTooFar";
      case "not_same_place":
        return "errorNotSamePlace";
      default:
        return "errorRetake";
    }
  }
  if (error === "invalid_request" && detail === "no_speech") {
    return "errorNoSpeech";
  }
  if (error === "conflict" && detail === "email_taken") {
    return "errorEmailTaken";
  }
  if (error === "conflict" && (detail === "not_provisioned" || detail === "anonymous_subject")) {
    return "errorNotProvisioned";
  }
  if (error === "conflict" && detail === "last_admin") {
    return "errorLastAdmin";
  }
  if (error === "conflict" || status === 409) {
    return "errorConflict";
  }
  if (error === "invalid_request" && detail === "invalid_assignee") {
    return "errorInvalidAssignee";
  }
  if (error === "forbidden" && detail === "test_login_limit") {
    return "errorTestLoginLimit";
  }
  if (error === "forbidden" && detail === "cannot_change_self") {
    return "errorCannotChangeSelf";
  }
  if (error === "forbidden" && detail === "account_disabled") {
    return "errorAccountDisabled";
  }
  if (error === "forbidden" && detail === "staff_account_required") {
    return "errorStaffAccountRequired";
  }
  if (error === "forbidden" && detail === "wrong_code") {
    return "errorWrongCode";
  }
  if (error === "rate_limited" || status === 429) {
    return "errorRateLimited";
  }
  if (error === "ai_unavailable" || status === 503) {
    return "errorAiUnavailable";
  }
  return "errorGeneric";
}

/** Fetches a JSON API route, maps errors to messages and validates the success body. */
export async function callApi<T>(input: string, init: RequestInit, schema: z.ZodType<T>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch {
    throw new ReportApiError("errorNetwork", 0);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const { error, detail } = (body ?? {}) as { error?: string; detail?: string };
    throw new ReportApiError(messageForError(response.status, error, detail), response.status);
  }
  // Validate at the boundary: a server or proxy surprise becomes a clear error, not a broken screen.
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    console.error("[report] unexpected API response", parsed.error);
    throw new ReportApiError("errorGeneric", response.status);
  }
  return parsed.data;
}

export function submitReport(token: string, photo: Blob, meta: CaptureMeta): Promise<SubmitResult> {
  const form = new FormData();
  form.append("image", photo, "photo.jpg");
  form.append("lat", String(meta.lat));
  form.append("lng", String(meta.lng));
  form.append("accuracy_m", String(Math.round(meta.accuracyM * 10) / 10));
  form.append("captured_at", meta.capturedAt.toISOString());
  form.append("ui_language", meta.uiLanguage);
  return callApi<SubmitResult>("/api/reports", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form }, submitResultSchema);
}

export function confirmReport(token: string, reportId: string, input: ConfirmInput): Promise<ConfirmResult> {
  return callApi<ConfirmResult>(`/api/reports/${encodeURIComponent(reportId)}/confirm`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      waste_present: input.wastePresent,
      waste_types: input.wasteTypes,
      amount: input.amount,
      use_for_training: input.useForTraining,
    }),
  }, confirmResultSchema);
}
