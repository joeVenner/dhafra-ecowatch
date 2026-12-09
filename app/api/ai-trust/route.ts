import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { aiTrustSchema, computeAiTrust, NOT_A_MODEL, TRUST_ROW_LIMIT, type AiTrust, type CleanupDecisionRow, type LabelRow, type VisionRow } from "@/lib/ai-trust/aggregate";
import { getServerConfig } from "@/lib/server/config";
import { serverError } from "@/lib/server/http";
import { createTtlCache } from "@/lib/server/ttl-cache";
import { getAdminClient } from "@/lib/supabase/admin";

/** PostgREST list literal for "model not in (...)". The names are constants, never user input. */
const NOT_A_MODEL_LIST = `(${NOT_A_MODEL.map((model) => `"${model}"`).join(",")})`;

interface VisionQueryRow {
  readonly report_id: string | null;
  readonly latency_ms: number | null;
  readonly plausibility: string | null;
  readonly confidence: string | null;
}

interface LabelQueryRow {
  readonly report_id: string | null;
  readonly ai_labels: unknown;
  readonly human_labels: unknown;
}

interface VerifyQueryRow {
  readonly cleanup_id: string | null;
  readonly cleanup: { readonly ai_verdict: string | null; readonly human_verdict: string | null } | null;
}

/**
 * GET /api/ai-trust: how the AI does against people, as public totals. No sign-in.
 * Only real reports and clean-ups analysed by a real model count (sample data and the demo
 * mock are excluded in the query). Nothing about who, where or what was said leaves the
 * server: only counts. Cached like /api/insights.
 */
async function loadAiTrust(): Promise<AiTrust> {
  const db = getAdminClient();
  const [vision, labels, verify] = await Promise.all([
    db
      .from("ai_analyses")
      .select("report_id, latency_ms, plausibility:output->>plausibility, confidence:output->>confidence, report:reports!inner(is_demo)")
      .eq("kind", "vision")
      .eq("report.is_demo", false)
      .not("model", "in", NOT_A_MODEL_LIST)
      .order("created_at", { ascending: false })
      .limit(TRUST_ROW_LIMIT),
    db
      .from("label_events")
      .select("report_id, ai_labels, human_labels, report:reports!inner(is_demo)")
      .eq("actor_role", "reporter")
      .eq("report.is_demo", false)
      .order("created_at", { ascending: false })
      .limit(TRUST_ROW_LIMIT),
    db
      .from("ai_analyses")
      .select("cleanup_id, cleanup:cleanups!inner(ai_verdict, human_verdict, is_demo, decided_at)")
      .eq("kind", "verify")
      .eq("cleanup.is_demo", false)
      .not("cleanup.decided_at", "is", null)
      .not("model", "in", NOT_A_MODEL_LIST)
      .order("created_at", { ascending: false })
      .limit(TRUST_ROW_LIMIT),
  ]);
  for (const [name, result] of [["vision", vision], ["labels", labels], ["verify", verify]] as const) {
    if (result.error) {
      throw new Error(`ai trust ${name} query failed: ${result.error.message}`);
    }
  }

  // Newest first: keep one analysis per report, so a retried call never counts twice.
  const seenReports = new Set<string>();
  const visionRows = ((vision.data ?? []) as unknown as VisionQueryRow[]).filter((row) => {
    if (row.report_id === null) {
      return true;
    }
    if (seenReports.has(row.report_id)) {
      return false;
    }
    seenReports.add(row.report_id);
    return true;
  });
  // A confirmation counts only when the suggestion it confirms came from a real model.
  const realReportIds = new Set(visionRows.flatMap((row) => (row.report_id ? [row.report_id] : [])));
  const visionInput: VisionRow[] = visionRows.map((row) => ({
    latencyMs: row.latency_ms,
    output: { plausibility: row.plausibility, confidence: row.confidence },
  }));
  const labelInput: LabelRow[] = ((labels.data ?? []) as unknown as LabelQueryRow[])
    .filter((row) => row.report_id !== null && realReportIds.has(row.report_id))
    .map((row) => ({ aiLabels: row.ai_labels, humanLabels: row.human_labels }));
  // A retried check stores more than one analysis per clean-up; count each clean-up once.
  const cleanupById = new Map<string, CleanupDecisionRow>();
  for (const row of (verify.data ?? []) as unknown as VerifyQueryRow[]) {
    if (row.cleanup_id && row.cleanup && !cleanupById.has(row.cleanup_id)) {
      cleanupById.set(row.cleanup_id, { aiVerdict: row.cleanup.ai_verdict, humanVerdict: row.cleanup.human_verdict });
    }
  }
  return aiTrustSchema.parse(computeAiTrust(visionInput, labelInput, [...cleanupById.values()]));
}

const cache = createTtlCache(loadAiTrust, () => getServerConfig().publicCacheSeconds * 1000);

export async function GET(): Promise<Response> {
  try {
    await connection();
    return Response.json(await cache.get(), {
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    unstable_rethrow(error);
    return serverError("GET /api/ai-trust", error);
  }
}
