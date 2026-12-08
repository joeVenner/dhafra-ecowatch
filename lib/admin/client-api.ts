import { z } from "zod";
import { callApi } from "@/lib/report/client-api";
import type { Role } from "@/lib/auth/roles";
import { accountEntrySchema, type AccountEntry, type CreateAccountInput } from "./accounts";
import { overviewResponseSchema, type OverviewResponse } from "./overview";

/** Browser calls for the admin panel. Every route checks the admin role on the server. */

const accountsResponseSchema = z.object({ accounts: z.array(accountEntrySchema) });
const createdSchema = z.object({ id: z.string() });
const okSchema = z.object({ ok: z.literal(true) });

function jsonInit(token: string, method: string, body: unknown): RequestInit {
  return { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export function getOverview(token: string): Promise<OverviewResponse> {
  return callApi("/api/admin/overview", { headers: { Authorization: `Bearer ${token}` } }, overviewResponseSchema);
}

export async function listAccounts(token: string): Promise<readonly AccountEntry[]> {
  const result = await callApi("/api/admin/accounts", { headers: { Authorization: `Bearer ${token}` } }, accountsResponseSchema);
  return result.accounts;
}

export async function createAccount(token: string, input: CreateAccountInput): Promise<string> {
  const result = await callApi("/api/admin/accounts", jsonInit(token, "POST", input), createdSchema);
  return result.id;
}

export async function changeAccount(token: string, id: string, change: { readonly role?: Role; readonly isDisabled?: boolean }): Promise<void> {
  await callApi(`/api/admin/accounts/${encodeURIComponent(id)}`, jsonInit(token, "PATCH", change), okSchema);
}
