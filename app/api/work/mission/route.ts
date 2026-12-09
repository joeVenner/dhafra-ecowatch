import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { withAiSpend } from "@/lib/ai-spend/budget";
import { createSupabaseSpendLedger } from "@/lib/ai-spend/ledger";
import { REVIEW_ROLES, WORKER_ROLES } from "@/lib/auth/roles";
import { BRIEFING_MAX_INPUT_TOKENS, BRIEFING_MAX_OUTPUT_TOKENS, briefingFacts, toMissionResponse, missionResponseSchema, type BriefingInput, type BriefingStatus } from "@/lib/mission/briefing";
import { MISSION_MAX_STOPS, planMission, type MissionSpot } from "@/lib/mission/plan";
import { buildWorklist, type Coordinates, type SpotRow } from "@/lib/responders/worklist";
import { isValidLatLng } from "@/lib/rules/geo";
import { getAiClient } from "@/lib/server/ai";
import { requireCaller } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import { apiError, readJsonBody, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

/** One budgeted text call with a 30 s timeout and one retry. */
export const maxDuration = 75;

const MAX_BODY_BYTES = 2048;
/** Enough for a run within 30 km; a lower cap keeps each plan cheap for the database. */
const MISSION_FETCH_LIMIT = 300;
/** One plan per person per this window, checked before any database work (security audit 2026-12-09). */
const PLAN_INTERVAL_MS = 5000;
/** Per server instance only: a cheap first line; the AI budget and its per-person limits are the real cap. */
const lastPlanAt = new Map<string, number>();

function isTooSoon(userId: string, now: number): boolean {
  const last = lastPlanAt.get(userId);
  if (last !== undefined && now - last < PLAN_INTERVAL_MS) {
    return true;
  }
  lastPlanAt.set(userId, now);
  // Keep the map small: forget people who planned long ago.
  if (lastPlanAt.size > 500) {
    for (const [id, at] of lastPlanAt) {
      if (now - at > PLAN_INTERVAL_MS) {
        lastPlanAt.delete(id);
      }
    }
  }
  return false;
}
/** Spots a run can include: never pending review (already cleaned, waiting for a check). */
const PLANNABLE_STATUSES = ["open", "claimed"] as const;
/** Exact coordinates of spots and of the crew: never stored by a browser or shared cache. */
const NO_STORE = "private, no-store";

const bodySchema = z
  .object({
    start: z
      .object({ lat: z.number(), lng: z.number() })
      .refine((point) => isValidLatLng(point))
      .nullable()
      .default(null),
    spotIds: z.array(z.uuid()).max(MISSION_MAX_STOPS).optional(),
  })
  .strict();

interface DetailRow {
  readonly id: string;
  readonly lat: number;
  readonly lng: number;
}

/**
 * POST /api/work/mission: plans a clean-up run for the signed-in worker. The plan (stops,
 * order, bags, crew, kit, safety steps, map links) is plain rules and always returned; a short
 * AI briefing is added when the daily AI budget allows. The start position is used for this
 * answer only and never stored. Only spots the caller could claim or already holds are used.
 */
export async function POST(request: Request): Promise<Response> {
  const response = await missionResponse(request);
  response.headers.set("Cache-Control", NO_STORE);
  return response;
}

async function missionResponse(request: Request): Promise<Response> {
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
    // After the cheap checks, before any database work.
    if (isTooSoon(caller.userId, Date.now())) {
      return apiError("rate_limited");
    }
    const { start, spotIds } = body.data;

    const admin = getAdminClient();
    let query = admin
      .from("spots")
      .select("id, status, waste_types, amount, animal_risk, priority_level, priority_score, priority_reasons, is_hazard, needs_review, report_count, first_reported_at, claimed_by, assigned_to")
      .in("status", [...PLANNABLE_STATUSES])
      .order("priority_score", { ascending: false })
      .limit(MISSION_FETCH_LIMIT);
    if (spotIds && spotIds.length > 0) {
      query = query.in("id", spotIds);
    }
    const { data: rows, error: spotsError } = await query;
    if (spotsError) {
      return serverError("mission spots", spotsError);
    }
    // Spots someone else holds are never planned: leave them out before the coordinates lookup.
    const spotRows = ((rows ?? []) as SpotRow[]).filter(
      (row) => row.status === "open" || row.claimed_by === caller.userId || row.assigned_to === caller.userId,
    );
    const coordinates = new Map<string, Coordinates>();
    if (spotRows.length > 0) {
      const { data: details, error: detailsError } = await admin.rpc("worklist_details", { spot_ids: spotRows.map((row) => row.id) });
      if (detailsError) {
        return serverError("mission details", detailsError);
      }
      for (const detail of (details ?? []) as DetailRow[]) {
        coordinates.set(detail.id, { lat: detail.lat, lng: detail.lng });
      }
    }
    // The worklist's own rules decide what this caller may take on.
    const { spots } = buildWorklist(spotRows, coordinates, new Map(), caller.userId, REVIEW_ROLES.includes(caller.role));
    const candidates: MissionSpot[] = spots
      .filter((spot) => spot.isClaimedByMe || spot.isAssignedToMe || spot.canClaim)
      .map((spot) => ({
        id: spot.id,
        lat: spot.lat,
        lng: spot.lng,
        priorityLevel: spot.priorityLevel,
        priorityScore: spot.priorityScore,
        wasteTypes: spot.wasteTypes,
        amount: spot.amount,
        animalRisk: spot.animalRisk,
        isHazard: spot.isHazard,
      }));
    const plan = planMission(candidates, start);
    if (plan.stops.length === 0) {
      return Response.json(missionResponseSchema.parse(toMissionResponse(plan, null, "unavailable")));
    }

    // The briefing is a bonus: any failure (budget, provider, missing migration) still returns the plan.
    let briefing: BriefingInput | null = null;
    let status: BriefingStatus = "unavailable";
    try {
      const config = getServerConfig();
      const ai = getAiClient();
      const outcome = await withAiSpend(
        createSupabaseSpendLedger(admin),
        {
          userId: caller.userId,
          tool: "mission_plan",
          maxInputTokens: BRIEFING_MAX_INPUT_TOKENS,
          maxOutputTokens: BRIEFING_MAX_OUTPUT_TOKENS,
          prices: config.ai.textPrices,
          limits: {
            dailyBudgetUsd: config.ai.dailyBudgetUsd,
            userDailyUsd: config.ai.toolDailyUsdPerUser,
            callsPerUserPerHour: config.ai.toolCallsPerUserPerHour,
          },
        },
        () => ai.writeMissionBriefing({ factsJson: briefingFacts(plan), maxOutputTokens: BRIEFING_MAX_OUTPUT_TOKENS }),
      );
      if (outcome.ok) {
        briefing = { output: outcome.result.output, model: outcome.result.meta.model };
        status = "ready";
      } else {
        status = outcome.reason;
      }
    } catch (error) {
      unstable_rethrow(error);
      console.error("[api] mission briefing failed; returning the plan without it", error);
    }
    const checked = missionResponseSchema.safeParse(toMissionResponse(plan, briefing, status));
    if (checked.success) {
      return Response.json(checked.data);
    }
    // A briefing that does not fit is dropped rather than losing the plan.
    console.error("[api] mission response failed validation; returning the plan alone", checked.error);
    return Response.json(missionResponseSchema.parse(toMissionResponse(plan, null, "unavailable")));
  } catch (error) {
    unstable_rethrow(error);
    return serverError("POST /api/work/mission", error);
  }
}
