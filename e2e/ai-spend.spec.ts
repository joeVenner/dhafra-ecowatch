import { expect, test } from "@playwright/test";
import { adminClient } from "./helpers";

interface ReserveRow {
  readonly event_id: number | null;
  readonly reason: string;
}

/**
 * The dollar budget is enforced in Postgres: parallel reservations can never pass the day's
 * budget, the service role is the only caller, and settling records the real cost.
 */
test("parallel AI spend reservations never exceed the daily budget", async () => {
  const db = adminClient();
  const { data: rows, error } = await db.from("ai_spend_events").select("reserved_usd, actual_usd").gte("created_at", new Date(new Date().setUTCHours(0, 0, 0, 0)).toISOString());
  expect(error).toBeNull();
  const spent = (rows ?? []).reduce((sum, row) => sum + Number(row.actual_usd ?? row.reserved_usd), 0);
  // Room for exactly five calls of one cent.
  const budget = Number((spent + 0.05).toFixed(6));
  const replies = await Promise.all(
    Array.from({ length: 10 }, () =>
      db.rpc("reserve_ai_spend", { p_user_id: null, p_tool: "test_budget", p_usd: 0.01, p_daily_budget_usd: budget, p_hourly_limit: 100 }).single<ReserveRow>(),
    ),
  );
  const reasons = replies.map((reply) => reply.data?.reason);
  expect(reasons.filter((reason) => reason === "ok")).toHaveLength(5);
  expect(reasons.filter((reason) => reason === "budget")).toHaveLength(5);

  // Settling one call at a lower real cost frees the difference for the next call.
  const firstId = replies.find((reply) => reply.data?.reason === "ok")?.data?.event_id;
  expect(firstId).toBeTruthy();
  expect((await db.rpc("settle_ai_spend", { p_event_id: firstId, p_actual_usd: 0 })).error).toBeNull();
  const again = await db.rpc("reserve_ai_spend", { p_user_id: null, p_tool: "test_budget", p_usd: 0.01, p_daily_budget_usd: budget, p_hourly_limit: 100 }).single<ReserveRow>();
  expect(again.data?.reason).toBe("ok");
});

test("only the server can reserve AI spend", async ({ request }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  expect(url).not.toBe("");
  const response = await request.post(`${url}/rest/v1/rpc/reserve_ai_spend`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    data: { p_user_id: null, p_tool: "test_budget", p_usd: 0, p_daily_budget_usd: 1000, p_hourly_limit: 100 },
  });
  expect(response.ok()).toBe(false);
  const table = await request.get(`${url}/rest/v1/ai_spend_events?select=id`, { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } });
  expect(table.ok()).toBe(false);
});
