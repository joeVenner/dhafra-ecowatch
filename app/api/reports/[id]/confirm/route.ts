import { z } from "zod";
import { visionAnalysisSchema, type VisionAnalysis } from "@/lib/ai/schemas";
import {
  planConfirmation,
  type ConfirmationPlan,
  type HumanLabels,
  type NearbySpot,
  type SpotFields,
} from "@/lib/reports/plan-confirmation";
import { pointsFor } from "@/lib/rules/points";
import { AMOUNTS, WASTE_TYPES } from "@/lib/rules/types";
import { requireCaller } from "@/lib/server/auth";
import { getServerConfig } from "@/lib/server/config";
import { apiError, serverError } from "@/lib/server/http";
import { getAdminClient } from "@/lib/supabase/admin";

const bodySchema = z
  .object({
    waste_present: z.boolean(),
    waste_types: z.array(z.enum(WASTE_TYPES)).max(WASTE_TYPES.length),
    amount: z.enum(AMOUNTS),
    use_for_training: z.boolean().default(false),
  })
  .strict();

const uuidSchema = z.uuid();

const MAX_MERGE_ATTEMPTS = 3;

function toColumns(spot: SpotFields) {
  return {
    waste_types: spot.wasteTypes,
    amount: spot.amount,
    animal_risk: spot.animalRisk,
    scene: spot.scene,
    priority_level: spot.priority.level,
    priority_score: spot.priority.score,
    priority_reasons: spot.priority.reasons,
    needs_review: spot.priority.needsReview,
    is_hazard: spot.isHazard,
  };
}

type PlaceResult =
  | {
      readonly ok: true;
      readonly plan: ConfirmationPlan;
      readonly spotId: string | null;
      readonly isMerged: boolean;
      readonly finalSpot: SpotFields | null;
    }
  | { readonly ok: false; readonly step: string; readonly error: unknown };

async function loadNearby(reportId: string, radiusM: number): Promise<NearbySpot[]> {
  const { data, error } = await getAdminClient().rpc("find_dedup_candidates_for_report", {
    p_report_id: reportId,
    radius_m: radiusM,
  });
  if (error) {
    throw error;
  }
  return (data ?? []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    status: row.status as NearbySpot["status"],
    wasteTypes: (row.waste_types ?? []) as NearbySpot["wasteTypes"],
    amount: (row.amount ?? null) as NearbySpot["amount"],
    animalRisk: (row.animal_risk ?? null) as NearbySpot["animalRisk"],
    scene: (row.scene ?? null) as NearbySpot["scene"],
    reportCount: Number(row.report_count),
    distanceM: Number(row.distance_m),
  }));
}

/**
 * Merges the report into a nearby spot or creates one, then links them.
 * Merges use optimistic concurrency: the update only applies if the spot's
 * report_count is unchanged since it was read; otherwise it re-reads and re-plans,
 * so two simultaneous reporters never overwrite each other's counts or types.
 */
async function placeReport(input: {
  readonly reportId: string;
  readonly userId: string;
  readonly ai: VisionAnalysis;
  readonly human: HumanLabels;
  readonly dedupRadiusM: number;
}): Promise<PlaceResult> {
  const admin = getAdminClient();
  const { reportId, userId, ai, human, dedupRadiusM } = input;
  try {
    for (let attempt = 1; attempt <= MAX_MERGE_ATTEMPTS; attempt++) {
      const isLastAttempt = attempt === MAX_MERGE_ATTEMPTS;
      // On the last attempt, stop competing for a busy spot and create a new one.
      const nearby = isLastAttempt ? [] : await loadNearby(reportId, dedupRadiusM);
      const plan = planConfirmation({ ai, human, nearby, dedupRadiusM, animalsNearby: null });

      if (plan.kind === "no_spot") {
        return { ok: true, plan, spotId: null, isMerged: false, finalSpot: null };
      }

      if (plan.kind === "merge") {
        const expectedCount = plan.spot.reportCount - 1;
        const { data: updated, error } = await admin
          .from("spots")
          .update({ ...toColumns(plan.spot), report_count: plan.spot.reportCount, last_reported_at: new Date().toISOString() })
          .eq("id", plan.spotId)
          .eq("report_count", expectedCount)
          .in("status", ["open", "claimed"])
          .select("id");
        if (error) {
          return { ok: false, step: "merge spot", error };
        }
        if (!updated || updated.length === 0) {
          continue;
        }
        const { error: linkError } = await admin.from("reports").update({ spot_id: plan.spotId }).eq("id", reportId);
        if (linkError) {
          return { ok: false, step: "link report to spot", error: linkError };
        }
        return { ok: true, plan, spotId: plan.spotId, isMerged: true, finalSpot: plan.spot };
      }

      const columns = toColumns(plan.spot);
      const { data: createdId, error: createError } = await admin.rpc("create_spot_from_report", {
        p_report_id: reportId,
        p_waste_types: columns.waste_types,
        p_amount: columns.amount,
        p_animal_risk: columns.animal_risk,
        p_scene: columns.scene,
        p_priority_level: columns.priority_level,
        p_priority_score: columns.priority_score,
        p_priority_reasons: columns.priority_reasons,
        p_needs_review: columns.needs_review,
        p_is_hazard: columns.is_hazard,
      });
      if (createError || typeof createdId !== "string") {
        return { ok: false, step: "create spot", error: createError ?? new Error("no spot id returned") };
      }
      const { error: linkError } = await admin.from("reports").update({ spot_id: createdId }).eq("id", reportId);
      if (linkError) {
        return { ok: false, step: "link report to spot", error: linkError };
      }
      const { error: auditError } = await admin.from("audit_events").insert({
        spot_id: createdId,
        actor_id: userId,
        from_status: null,
        to_status: "open",
        evidence_path: `reports/${reportId}.jpg`,
        note: "spot created from report",
      });
      if (auditError) {
        console.error("[api] failed to write audit event", auditError);
      }
      return { ok: true, plan, spotId: createdId, isMerged: false, finalSpot: plan.spot };
    }
    return { ok: false, step: "merge retries exhausted", error: new Error("unreachable: last attempt always creates") };
  } catch (error) {
    return { ok: false, step: "place report", error };
  }
}

/**
 * POST /api/reports/:id/confirm: the reporter accepts or corrects the AI labels.
 * Stores AI and human labels side by side (label_events), then merges the report
 * into a nearby spot or creates one, and awards points.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/reports/[id]/confirm">): Promise<Response> {
  try {
    const access = await requireCaller(request);
    if (!access.ok) {
      return access.response;
    }
    const { caller } = access;
    const { id } = await ctx.params;
    if (!uuidSchema.safeParse(id).success) {
      return apiError("not_found");
    }
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return apiError("invalid_request", body.error.issues.map((issue) => issue.path.join(".")).join(", "));
    }

    const admin = getAdminClient();
    const { data: report, error: reportError } = await admin
      .from("reports")
      .select("id, reporter_id, confirmed_at")
      .eq("id", id)
      .maybeSingle();
    if (reportError) {
      return serverError("load report", reportError);
    }
    // Same answer for "missing" and "someone else's" so report ids can't be probed.
    if (!report || report.reporter_id !== caller.userId) {
      return apiError("not_found");
    }
    if (report.confirmed_at !== null) {
      return apiError("conflict", "already_confirmed");
    }

    const { data: analysisRow, error: analysisError } = await admin
      .from("ai_analyses")
      .select("output")
      .eq("report_id", id)
      .eq("kind", "vision")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (analysisError) {
      return serverError("load analysis", analysisError);
    }
    const ai = visionAnalysisSchema.safeParse(analysisRow?.output);
    if (!ai.success) {
      return serverError("stored analysis invalid", ai.error);
    }

    const config = getServerConfig();
    const human = { wastePresent: body.data.waste_present, wasteTypes: body.data.waste_types, amount: body.data.amount };

    // Claim the report first: the conditional update makes double-submits harmless.
    const { data: claimed, error: claimError } = await admin
      .from("reports")
      .update({ confirmed_at: new Date().toISOString(), use_for_training: body.data.use_for_training })
      .eq("id", id)
      .is("confirmed_at", null)
      .select("id");
    if (claimError) {
      return serverError("mark report confirmed", claimError);
    }
    if (!claimed || claimed.length === 0) {
      return apiError("conflict", "already_confirmed");
    }

    // From here on, any failure releases the claim so the reporter can retry.
    const placed = await placeReport({ reportId: id, userId: caller.userId, ai: ai.data, human, dedupRadiusM: config.dedupRadiusM });
    if (!placed.ok) {
      const { error: releaseError } = await admin.from("reports").update({ confirmed_at: null }).eq("id", id);
      if (releaseError) {
        console.error("[api] failed to release report claim", releaseError);
      }
      return serverError(`confirm: ${placed.step}`, placed.error);
    }
    const { plan, spotId, isMerged, finalSpot } = placed;

    const { error: labelError } = await admin.from("label_events").insert({
      report_id: id,
      actor_id: caller.userId,
      actor_role: "reporter",
      ai_labels: { waste_present: ai.data.waste_present, waste_types: ai.data.waste_types, amount: ai.data.amount },
      human_labels: { waste_present: human.wastePresent, waste_types: human.wasteTypes, amount: human.amount },
      agreed: plan.agreed,
    });
    if (labelError) {
      // The report is placed; losing one label row is better than failing the reporter.
      console.error("[api] failed to insert label event", labelError);
    }

    if (spotId === null || finalSpot === null) {
      return Response.json({ spotId: null, merged: false, pointsAwarded: 0, agreed: plan.agreed });
    }

    const points = pointsFor("confirmedReport");
    const { error: pointsError } = await admin.rpc("add_points", { p_user_id: caller.userId, p_delta: points });
    if (pointsError) {
      console.error("[api] failed to add points", pointsError);
    }

    return Response.json({
      spotId,
      merged: isMerged,
      reportCount: finalSpot.reportCount,
      priority: { level: finalSpot.priority.level, reasons: finalSpot.priority.reasons },
      isHazard: finalSpot.isHazard,
      pointsAwarded: pointsError ? 0 : points,
      agreed: plan.agreed,
    });
  } catch (error) {
    return serverError("POST /api/reports/[id]/confirm", error);
  }
}
