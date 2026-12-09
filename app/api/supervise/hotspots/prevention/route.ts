import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { withAiSpend } from "@/lib/ai-spend/budget";
import { createSupabaseSpendLedger } from "@/lib/ai-spend/ledger";
import { REVIEW_ROLES } from "@/lib/auth/roles";
import { loadPatterns } from "@/lib/hotspots/load";
import {
  HOTSPOT_KEY_PATTERN,
  isUsableDraft,
  preventionFacts,
  preventionResponseSchema,
  PREVENTION_MAX_INPUT_TOKENS,
  PREVENTION_MAX_OUTPUT_TOKENS,
  toPreventionResponse,
  type PreventionResponse,
} from "@/lib/hotspots/prevention";
import { getAiClient } from "@/lib/server/ai";
import { requireCaller } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import { apiError, readJsonBody, serverError } from "@/lib/server/http";
import { createThrottle } from "@/lib/server/throttle";
import { getAdminClient } from "@/lib/supabase/admin";

/** One budgeted text call with a 30 s timeout. */
export const maxDuration = 75;

const MAX_BODY_BYTES = 512;
const NO_STORE = "private, no-store";
/** The same facts give the same drafts for a while: reuse them instead of paying again (per instance). */
const DRAFT_REUSE_MS = 6 * 60 * 60 * 1000;
const draftThrottle = createThrottle(5000);
const recentDrafts = new Map<string, { readonly at: number; readonly response: PreventionResponse }>();

const bodySchema = z.object({ key: z.string().max(32).regex(HOTSPOT_KEY_PATTERN) }).strict();
/** At most a few hotspots exist; a hard cap keeps the reuse map small whatever happens. */
const MAX_REUSED_DRAFTS = 50;

/**
 * POST /api/supervise/hotspots/prevention: AI drafts of a sign and a short message for one
 * hotspot, in English and Arabic, for supervisors and admins to edit and use. Nothing is sent
 * or published. The AI sees counts and waste types only, and the call is on the daily budget.
 */
export async function POST(request: Request): Promise<Response> {
  const response = await preventionResponse(request);
  response.headers.set("Cache-Control", NO_STORE);
  return response;
}

async function preventionResponse(request: Request): Promise<Response> {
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
    // Patterns are cached per instance, so finding the hotspot is cheap; the throttle only
    // guards real AI calls, so reusing a draft never blocks the next one (code review 2026-12-09).
    const admin = getAdminClient();
    const hotspot = (await loadPatterns(admin)).hotspots.find((candidate) => candidate.key === body.data.key);
    if (!hotspot) {
      return apiError("not_found");
    }
    const factsJson = preventionFacts(hotspot);
    const cacheKey = `${hotspot.key}|${factsJson}`;
    const cached = recentDrafts.get(cacheKey);
    if (cached && Date.now() - cached.at < DRAFT_REUSE_MS) {
      return Response.json(cached.response);
    }
    if (draftThrottle.isTooSoon(caller.userId, Date.now())) {
      return apiError("rate_limited");
    }
    // Two first requests at the same moment can both pay; acceptable at pilot scale.

    let result: PreventionResponse = { status: "unavailable", draft: null };
    try {
      const config = getServerConfig();
      const ai = getAiClient();
      const outcome = await withAiSpend(
        createSupabaseSpendLedger(admin),
        {
          userId: caller.userId,
          tool: "hotspots",
          maxInputTokens: PREVENTION_MAX_INPUT_TOKENS,
          maxOutputTokens: PREVENTION_MAX_OUTPUT_TOKENS,
          prices: config.ai.textPrices,
          limits: {
            dailyBudgetUsd: config.ai.dailyBudgetUsd,
            userDailyUsd: config.ai.toolDailyUsdPerUser,
            callsPerUserPerHour: config.ai.toolCallsPerUserPerHour,
          },
        },
        () => ai.draftPrevention({ factsJson, maxOutputTokens: PREVENTION_MAX_OUTPUT_TOKENS }),
      );
      if (!outcome.ok) {
        result = { status: outcome.reason, draft: null };
      } else if (isUsableDraft(outcome.result.output)) {
        result = toPreventionResponse(outcome.result.output, outcome.result.meta.model);
        // At most a few hotspots exist; drop stale drafts so the map stays small.
        for (const [key, entry] of recentDrafts) {
          if (Date.now() - entry.at >= DRAFT_REUSE_MS) {
            recentDrafts.delete(key);
          }
        }
        if (recentDrafts.size >= MAX_REUSED_DRAFTS) {
          const oldest = recentDrafts.keys().next().value;
          if (oldest !== undefined) {
            recentDrafts.delete(oldest);
          }
        }
        recentDrafts.set(cacheKey, { at: Date.now(), response: result });
      } else {
        console.error("[api] prevention draft carried a link or phone number; dropped");
      }
    } catch (error) {
      unstable_rethrow(error);
      console.error("[api] prevention draft failed", error);
    }
    return Response.json(preventionResponseSchema.parse(result));
  } catch (error) {
    unstable_rethrow(error);
    return serverError("POST /api/supervise/hotspots/prevention", error);
  }
}
