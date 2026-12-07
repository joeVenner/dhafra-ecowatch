import { z } from "zod";
import { callApi } from "@/lib/report/client-api";
import { worklistResponseSchema, type WorklistEntry } from "./worklist";

/** Browser calls for the caller's profile and responder sign-in. */

const ROLES = ["reporter", "responder", "admin"] as const;
export type Role = (typeof ROLES)[number];

const meSchema = z.object({ role: z.enum(ROLES), nickname: z.string().nullable(), points: z.number().int() });
export type Me = z.infer<typeof meSchema>;

const redeemSchema = z.object({ role: z.enum(ROLES) });

export function isResponderRole(role: Role): boolean {
  return role === "responder" || role === "admin";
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
