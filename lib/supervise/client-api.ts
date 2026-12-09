import { z } from "zod";
import { callApi } from "@/lib/report/client-api";
import { superviseResponseSchema, type ReviewAction, type SuperviseResponse } from "./supervise";
import { assignHintResponseSchema, type AssignHintResponse } from "./workload";

/** Browser calls for the worker admin panel. Every route checks the role on the server. */

const okSchema = z.object({ ok: z.literal(true) });

function postInit(token: string, body: unknown): RequestInit {
  return { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export function getSupervise(token: string): Promise<SuperviseResponse> {
  return callApi("/api/supervise", { headers: { Authorization: `Bearer ${token}` } }, superviseResponseSchema);
}

export async function assignSpot(token: string, spotId: string, assigneeId: string | null): Promise<void> {
  await callApi(`/api/spots/${encodeURIComponent(spotId)}/assign`, postInit(token, { assigneeId }), okSchema);
}

export async function reviewSpot(token: string, spotId: string, action: ReviewAction): Promise<void> {
  await callApi(`/api/spots/${encodeURIComponent(spotId)}/review`, postInit(token, { action }), okSchema);
}

/** Asks the AI which worker should take a spot. Nothing is assigned. */
export function suggestAssignee(token: string, spotId: string): Promise<AssignHintResponse> {
  return callApi("/api/supervise/assign-suggestion", postInit(token, { spotId }), assignHintResponseSchema);
}
