import { askResponseSchema, type AskResponse } from "@/lib/ask/answer";
import type { Patterns } from "@/lib/hotspots/patterns";
import { patternsResponseSchema, preventionResponseSchema, type PreventionResponse } from "@/lib/hotspots/prevention";
import { missionResponseSchema, type MissionResponse } from "@/lib/mission/briefing";
import { z } from "zod";
import { ROLES, WORKER_ROLES, type Role } from "@/lib/auth/roles";
import { callApi } from "@/lib/report/client-api";
import { spotDetailSchema, type SpotDetail } from "@/lib/work/spot-detail";
import { workStatsSchema, type WorkStats } from "@/lib/work/stats";
import { worklistResponseSchema, type WorklistEntry } from "./worklist";

/** Browser calls for the caller's profile and responder sign-in. */

export type { Role } from "@/lib/auth/roles";

const meSchema = z.object({
  role: z.enum(ROLES),
  nickname: z.string().nullable(),
  points: z.number().int(),
  email: z.string().nullable(),
  isAnonymous: z.boolean(),
});
export type Me = z.infer<typeof meSchema>;

const redeemSchema = z.object({ role: z.enum(ROLES) });

export function isResponderRole(role: Role): boolean {
  return WORKER_ROLES.includes(role);
}

export function getMe(token: string): Promise<Me> {
  return callApi("/api/me", { headers: { Authorization: `Bearer ${token}` } }, meSchema);
}

export async function redeemInvite(token: string, code: string, nickname: string): Promise<Role> {
  const result = await callApi(
    "/api/responder/redeem",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ code, nickname }),
    },
    redeemSchema,
  );
  return result.role;
}

export function getWorklist(token: string): Promise<{ readonly spots: readonly WorklistEntry[]; readonly isTruncated: boolean }> {
  return callApi("/api/responder/worklist", { headers: { Authorization: `Bearer ${token}` } }, worklistResponseSchema);
}

const claimResultSchema = z.object({ id: z.string(), status: z.string() });

export async function setClaim(token: string, spotId: string, action: "claim" | "release"): Promise<void> {
  await callApi(
    `/api/spots/${encodeURIComponent(spotId)}/claim`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    },
    claimResultSchema,
  );
}

/** The caller's own clean-up numbers and points (worker roles). */
export function getWorkStats(token: string): Promise<WorkStats> {
  return callApi("/api/work/stats", { headers: { Authorization: `Bearer ${token}` } }, workStatsSchema);
}

/** One spot in full for workers: exact location, reports with photos and AI text, history. */
export function getSpotDetail(token: string, spotId: string): Promise<SpotDetail> {
  return callApi(`/api/work/spots/${encodeURIComponent(spotId)}`, { headers: { Authorization: `Bearer ${token}` } }, spotDetailSchema);
}

/** Plans a clean-up run (worker roles). The start position is sent once and never stored. */
export function planMissionRun(token: string, start: { readonly lat: number; readonly lng: number } | null): Promise<MissionResponse> {
  return callApi(
    "/api/work/mission",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ start }),
    },
    missionResponseSchema,
  );
}

/** Hotspots and patterns so far (supervisor and admin). */
export function getHotspots(token: string): Promise<Patterns> {
  return callApi("/api/supervise/hotspots", { headers: { Authorization: `Bearer ${token}` } }, patternsResponseSchema);
}

/** AI drafts of prevention messages for one hotspot (budgeted; nothing is sent). */
export function draftPrevention(token: string, key: string): Promise<PreventionResponse> {
  return callApi(
    "/api/supervise/hotspots/prevention",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    },
    preventionResponseSchema,
  );
}

/** "Ask the data": a staff question answered by counts from the app (budgeted). */
export function askTheData(token: string, question: string): Promise<AskResponse> {
  return callApi(
    "/api/work/ask",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    },
    askResponseSchema,
  );
}
