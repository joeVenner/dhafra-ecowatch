import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { withAiSpend } from "@/lib/ai-spend/budget";
import { createSupabaseSpendLedger } from "@/lib/ai-spend/ledger";
import { REVIEW_ROLES } from "@/lib/auth/roles";
import { getAiClient } from "@/lib/server/ai";
import { requireCaller } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import { apiError, readJsonBody, serverError } from "@/lib/server/http";
import { createThrottle } from "@/lib/server/throttle";
import { getAdminClient } from "@/lib/supabase/admin";
import type { AssignableSpot } from "@/lib/supervise/supervise";
import { loadTeam } from "@/lib/supervise/team-load";
import {
  ASSIGN_HINT_MAX_INPUT_TOKENS,
  ASSIGN_HINT_MAX_OUTPUT_TOKENS,
  ASSIGN_MAX_CANDIDATES,
  assignFacts,
  assignHintResponseSchema,
  pickedWorker,
  workersByLoad,
  type AssignHintResponse,
} from "@/lib/supervise/workload";

/** One budgeted text call with a 30 s timeout. */
export const maxDuration = 75;

const MAX_BODY_BYTES = 256;
const bodySchema = z.object({ spotId: z.uuid() }).strict();
const hintThrottle = createThrottle(3000);

interface SpotRow {
  readonly id: string;
  readonly status: AssignableSpot["status"];
  readonly waste_types: AssignableSpot["wasteTypes"];
  readonly amount: AssignableSpot["amount"];
  readonly priority_level: AssignableSpot["priorityLevel"];
  readonly priority_score: number;
  readonly is_hazard: boolean;
  readonly report_count: number;
  readonly first_reported_at: string;
  readonly assigned_to: string | null;
}

/**
 * POST /api/supervise/assign-suggestion { spotId }: the AI suggests which worker should take an
 * open spot, with a one-line reason in English and Arabic. It sees the spot's enums and counts
 * and up to 8 workers (least busy first, by fixed rules) as W1..W8 with load counts only. The
 * suggestion is not stored and nothing is assigned: a worker admin decides. On the daily budget.
 */
export async function POST(request: Request): Promise<Response> {
  const response = await suggestionResponse(request);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

async function suggestionResponse(request: Request): Promise<Response> {
  try {
    const access = await requireCaller(request, REVIEW_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const { caller } = access;
    const body = await readJsonBody(request, bodySchema, MAX_BODY_BYTES);
    if (!body.ok) {
      return body.response;
    }
    const now = new Date();
    // Before any database read, so not-found and no-worker answers are throttled too.
    if (hintThrottle.isTooSoon(caller.userId, now.getTime())) {
      return apiError("rate_limited");
    }
    const admin = getAdminClient();
    const { data: row, error } = await admin
      .from("spots")
      .select("id, status, waste_types, amount, priority_level, priority_score, is_hazard, report_count, first_reported_at, assigned_to")
      .eq("id", body.data.spotId)
      .in("status", ["open", "claimed"])
      .maybeSingle();
    if (error) {
      return serverError("assign suggestion spot", error);
    }
    if (!row) {
      return apiError("not_found");
    }
    const spotRow = row as SpotRow;
    // The worker who already has the spot is not suggested again.
    const candidates = workersByLoad(await loadTeam(admin, now))
      .filter((member) => member.id !== spotRow.assigned_to)
      .slice(0, ASSIGN_MAX_CANDIDATES);
    if (candidates.length === 0) {
      return Response.json(assignHintResponseSchema.parse({ status: "no_workers", hint: null } satisfies AssignHintResponse));
    }
    const spot: AssignableSpot = {
      id: spotRow.id,
      status: spotRow.status,
      wasteTypes: spotRow.waste_types,
      amount: spotRow.amount,
      priorityLevel: spotRow.priority_level,
      priorityScore: spotRow.priority_score,
      isHazard: spotRow.is_hazard,
      reportCount: spotRow.report_count,
      firstReportedAt: spotRow.first_reported_at,
      assignedTo: spotRow.assigned_to,
    };
    const factsJson = assignFacts(spot, candidates, now);

    let result: AssignHintResponse = { status: "unavailable", hint: null };
    try {
      const config = getServerConfig();
      const ai = getAiClient();
      const outcome = await withAiSpend(
        createSupabaseSpendLedger(admin),
        {
          userId: caller.userId,
          tool: "assign_hint",
          maxInputTokens: ASSIGN_HINT_MAX_INPUT_TOKENS,
          maxOutputTokens: ASSIGN_HINT_MAX_OUTPUT_TOKENS,
          prices: config.ai.textPrices,
          limits: {
            dailyBudgetUsd: config.ai.dailyBudgetUsd,
            userDailyUsd: config.ai.toolDailyUsdPerUser,
            callsPerUserPerHour: config.ai.toolCallsPerUserPerHour,
          },
        },
        () => ai.suggestAssignee({ factsJson, maxOutputTokens: ASSIGN_HINT_MAX_OUTPUT_TOKENS }),
      );
      if (!outcome.ok) {
        result = { status: outcome.reason, hint: null };
      } else {
        const worker = pickedWorker(outcome.result.output, candidates);
        if (worker) {
          result = {
            status: "ready",
            hint: { workerId: worker.id, reason: { en: outcome.result.output.reason_en, ar: outcome.result.output.reason_ar }, model: outcome.result.meta.model },
          };
        } else {
          console.error("[api] assign suggestion named no listed worker or carried a link; dropped");
        }
      }
    } catch (aiError) {
      unstable_rethrow(aiError);
      console.error("[api] assign suggestion failed", aiError);
    }
    return Response.json(assignHintResponseSchema.parse(result));
  } catch (error) {
    unstable_rethrow(error);
    return serverError("POST /api/supervise/assign-suggestion", error);
  }
}
