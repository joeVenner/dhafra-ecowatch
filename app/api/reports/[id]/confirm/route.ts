import { z } from "zod";
import { visionAnalysisSchema } from "@/lib/ai/schemas";
import { planConfirmation, type NearbySpot, type SpotFields } from "@/lib/reports/plan-confirmation";
import { pointsFor } from "@/lib/rules/points";
import { AMOUNTS, WASTE_TYPES } from "@/lib/rules/types";
import { getCaller } from "@/lib/server/auth";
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

/**
 * POST /api/reports/:id/confirm: the reporter accepts or corrects the AI labels.
 * Stores AI and human labels side by side (label_events), then merges the report
 * into a nearby spot or creates one, and awards points.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/reports/[id]/confirm">): Promise<Response> {
  try {
    const caller = await getCaller(request);
    if (!caller) {
      return apiError("unauthorized");
    }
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
    const { data: nearbyRows, error: nearbyError } = await admin.rpc("find_dedup_candidates_for_report", {
      p_report_id: id,
      radius_m: config.dedupRadiusM,
    });
    if (nearbyError) {
      return serverError("find dedup candidates", nearbyError);
    }
    const nearby: NearbySpot[] = (nearbyRows ?? []).map((row: Record<string, unknown>) => ({
      id: String(row.id),
      status: row.status as NearbySpot["status"],
      wasteTypes: (row.waste_types ?? []) as NearbySpot["wasteTypes"],
      amount: (row.amount ?? null) as NearbySpot["amount"],
      animalRisk: (row.animal_risk ?? null) as NearbySpot["animalRisk"],
      scene: (row.scene ?? null) as NearbySpot["scene"],
      reportCount: Number(row.report_count),
      distanceM: Number(row.distance_m),
    }));

    const human = { wastePresent: body.data.waste_present, wasteTypes: body.data.waste_types, amount: body.data.amount };
    const plan = planConfirmation({ ai: ai.data, human, nearby, dedupRadiusM: config.dedupRadiusM, animalsNearby: null });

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

    const { error: labelError } = await admin.from("label_events").insert({
      report_id: id,
      actor_id: caller.userId,
      actor_role: "reporter",
      ai_labels: { waste_present: ai.data.waste_present, waste_types: ai.data.waste_types, amount: ai.data.amount },
      human_labels: { waste_present: human.wastePresent, waste_types: human.wasteTypes, amount: human.amount },
      agreed: plan.agreed,
    });
    if (labelError) {
      return serverError("insert label event", labelError);
    }

    if (plan.kind === "no_spot") {
      return Response.json({ spotId: null, merged: false, pointsAwarded: 0, agreed: plan.agreed });
    }

    const toColumns = (spot: SpotFields) => ({
      waste_types: spot.wasteTypes,
      amount: spot.amount,
      animal_risk: spot.animalRisk,
      scene: spot.scene,
      priority_level: spot.priority.level,
      priority_score: spot.priority.score,
      priority_reasons: spot.priority.reasons,
      needs_review: spot.priority.needsReview,
      is_hazard: spot.isHazard,
    });
    let finalSpot: SpotFields = plan.spot;

    let spotId: string | null = null;
    let isMerged = false;
    if (plan.kind === "merge") {
      // Guard on status: if the spot was cleaned or flagged meanwhile, fall back to a new spot.
      const { data: updated, error: mergeError } = await admin
        .from("spots")
        .update({ ...toColumns(plan.spot), report_count: plan.spot.reportCount, last_reported_at: new Date().toISOString() })
        .eq("id", plan.spotId)
        .in("status", ["open", "claimed"])
        .select("id");
      if (mergeError) {
        return serverError("merge spot", mergeError);
      }
      if (updated && updated.length > 0) {
        spotId = plan.spotId;
        isMerged = true;
      }
    }

    if (spotId === null) {
      if (plan.kind === "merge") {
        // The target closed between planning and writing: plan again as a fresh spot.
        const fresh = planConfirmation({ ai: ai.data, human, nearby: [], dedupRadiusM: config.dedupRadiusM, animalsNearby: null });
        if (fresh.kind !== "create") {
          return serverError("re-plan spot", new Error(`unexpected plan ${fresh.kind}`));
        }
        finalSpot = fresh.spot;
      }
      const columns = toColumns(finalSpot);
      const { data: createdId, error: createError } = await admin.rpc("create_spot_from_report", {
        p_report_id: id,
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
        return serverError("create spot", createError);
      }
      spotId = createdId;
      const { error: auditError } = await admin.from("audit_events").insert({
        spot_id: spotId,
        actor_id: caller.userId,
        from_status: null,
        to_status: "open",
        evidence_path: `reports/${id}.jpg`,
        note: "spot created from report",
      });
      if (auditError) {
        console.error("[api] failed to write audit event", auditError);
      }
    }

    const { error: linkError } = await admin.from("reports").update({ spot_id: spotId }).eq("id", id);
    if (linkError) {
      return serverError("link report to spot", linkError);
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
