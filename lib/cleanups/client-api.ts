import { z } from "zod";
import { verifyAnalysisSchema, type VerifyAnalysis } from "@/lib/ai/schemas";
import { callApi } from "@/lib/report/client-api";
import type { HumanDecision } from "@/lib/rules/types";

/** Browser calls for the clean-up flow (US-6). */

export interface CleanupMeta {
  readonly lat: number;
  readonly lng: number;
  readonly accuracyM: number;
  readonly capturedAt: Date;
  readonly kgRemoved: number | null;
  readonly bagsFilled: number | null;
}

const submitSchema = z.object({ cleanupId: z.string(), analysis: verifyAnalysisSchema, isDemo: z.boolean() });
export interface CleanupSubmitResult {
  readonly cleanupId: string;
  readonly analysis: VerifyAnalysis;
  readonly isDemo: boolean;
}

const decisionSchema = z.object({ status: z.string(), isVerifiedClean: z.boolean(), pointsAwarded: z.number() });
export type DecisionResult = z.infer<typeof decisionSchema>;

export function submitCleanup(token: string, spotId: string, photo: Blob, meta: CleanupMeta): Promise<CleanupSubmitResult> {
  const form = new FormData();
  form.append("image", photo, "after.jpg");
  form.append("lat", String(meta.lat));
  form.append("lng", String(meta.lng));
  form.append("accuracy_m", String(Math.round(meta.accuracyM * 10) / 10));
  form.append("captured_at", meta.capturedAt.toISOString());
  if (meta.kgRemoved !== null) {
    form.append("kg_removed", String(meta.kgRemoved));
  }
  if (meta.bagsFilled !== null) {
    form.append("bags_filled", String(meta.bagsFilled));
  }
  return callApi(
    `/api/spots/${encodeURIComponent(spotId)}/cleanups`,
    { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form },
    submitSchema,
  );
}

export function decideCleanup(token: string, cleanupId: string, decision: HumanDecision, note: string): Promise<DecisionResult> {
  return callApi(
    `/api/cleanups/${encodeURIComponent(cleanupId)}/decision`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ decision, note }),
    },
    decisionSchema,
  );
}

const pendingSchema = submitSchema.extend({ photoUrl: z.string() });
export type PendingCleanup = z.infer<typeof pendingSchema>;

/** The caller's undecided clean-up on a spot, to resume the review step. */
export function getPendingCleanup(token: string, spotId: string): Promise<PendingCleanup> {
  return callApi(`/api/spots/${encodeURIComponent(spotId)}/cleanups`, { headers: { Authorization: `Bearer ${token}` } }, pendingSchema);
}
