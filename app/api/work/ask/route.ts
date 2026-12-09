import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { withAiSpend } from "@/lib/ai-spend/budget";
import { createSupabaseSpendLedger } from "@/lib/ai-spend/ledger";
import {
  answerQuery,
  ASK_MAX_INPUT_TOKENS,
  ASK_MAX_OUTPUT_TOKENS,
  ASK_QUESTION_MAX,
  askResponseSchema,
  toQueryView,
  type AskResponse,
} from "@/lib/ask/answer";
import { WORKER_ROLES } from "@/lib/auth/roles";
import { loadPatternSpots, PATTERN_ROW_LIMIT } from "@/lib/hotspots/load";
import { getAiClient } from "@/lib/server/ai";
import { requireCaller } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import { apiError, readJsonBody, serverError } from "@/lib/server/http";
import { createThrottle } from "@/lib/server/throttle";
import { getAdminClient } from "@/lib/supabase/admin";

/** One budgeted text call with a 30 s timeout. */
export const maxDuration = 75;

const MAX_BODY_BYTES = 1024;
const NO_STORE = "private, no-store";
/** A cheap first line per instance; the shared AI budget limits are the real cap. */
const askThrottle = createThrottle(5000);

const bodySchema = z.object({ question: z.string().trim().min(3).max(ASK_QUESTION_MAX) }).strict();

/**
 * POST /api/work/ask: "Ask the data" for staff. The AI only maps the question to a fixed
 * query; the answer is counted here from rounded spot data, and every word shown is written
 * by the app. The question is not stored. Budgeted like every on-demand AI tool.
 */
export async function POST(request: Request): Promise<Response> {
  const response = await askResponse(request);
  response.headers.set("Cache-Control", NO_STORE);
  return response;
}

async function askResponse(request: Request): Promise<Response> {
  try {
    const access = await requireCaller(request, WORKER_ROLES);
    if (!access.ok) {
      return access.response;
    }
    const { caller } = access;
    const body = await readJsonBody(request, bodySchema, MAX_BODY_BYTES);
    if (!body.ok) {
      return body.response;
    }
    if (askThrottle.isTooSoon(caller.userId, Date.now())) {
      return apiError("rate_limited");
    }

    const admin = getAdminClient();
    // Read (cached) before spending, so a database failure never costs a question.
    const spots = await loadPatternSpots(admin);
    let result: AskResponse = { status: "unavailable", answer: null, model: null };
    try {
      const config = getServerConfig();
      const ai = getAiClient();
      const outcome = await withAiSpend(
        createSupabaseSpendLedger(admin),
        {
          userId: caller.userId,
          tool: "assistant",
          maxInputTokens: ASK_MAX_INPUT_TOKENS,
          maxOutputTokens: ASK_MAX_OUTPUT_TOKENS,
          prices: config.ai.textPrices,
          limits: {
            dailyBudgetUsd: config.ai.dailyBudgetUsd,
            userDailyUsd: config.ai.toolDailyUsdPerUser,
            callsPerUserPerHour: config.ai.toolCallsPerUserPerHour,
          },
        },
        () => ai.parseAskQuestion({ question: body.data.question, maxOutputTokens: ASK_MAX_OUTPUT_TOKENS }),
      );
      if (!outcome.ok) {
        result = { status: outcome.reason, answer: null, model: null };
      } else {
        result = {
          status: "ready",
          answer: answerQuery(spots, toQueryView(outcome.result.output), new Date(), PATTERN_ROW_LIMIT),
          model: outcome.result.meta.model,
        };
      }
    } catch (error) {
      unstable_rethrow(error);
      // Never log the question itself: staff may type names or other personal details.
      console.error("[api] ask failed", error instanceof Error ? error.name : "unknown");
    }
    return Response.json(askResponseSchema.parse(result));
  } catch (error) {
    unstable_rethrow(error);
    return serverError("POST /api/work/ask", error);
  }
}
