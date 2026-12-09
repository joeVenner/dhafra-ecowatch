import { expect, test } from "@playwright/test";
import { adminClient, createStaff } from "./helpers";

interface ReserveRow {
  readonly event_id: number | null;
  readonly reason: string;
}

const TOOL = "test_budget";

function startOfUtcDay(): string {
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  return day.toISOString();
}

async function spentToday(): Promise<number> {
  const { data, error } = await adminClient().from("ai_spend_events").select("reserved_usd, actual_usd").gte("created_at", startOfUtcDay());
  expect(error).toBeNull();
  return (data ?? []).reduce((sum, row) => sum + Number(row.actual_usd ?? row.reserved_usd), 0);
}

function reserve(userId: string | null, usd: number, budget: number, userDaily = 100) {
  return adminClient()
    .rpc("reserve_ai_spend", { p_user_id: userId, p_tool: TOOL, p_usd: usd, p_daily_budget_usd: budget, p_user_daily_usd: userDaily, p_hourly_limit: 100 })
    .single<ReserveRow>();
}

// These rows only exist to test the ledger: remove them so they never count towards a real day.
test.afterAll(async () => {
  await adminClient().from("ai_spend_events").delete().eq("tool", TOOL);
});

/**
 * The dollar budget is enforced in Postgres: parallel reservations can never pass the day's
 * budget or one person's share, every call needs a person, and settling records the real cost.
 */
test("parallel AI spend reservations never exceed the daily budget", async () => {
  const people = await Promise.all([createStaff("responder"), createStaff("responder")]);
  // Room for exactly five calls of one cent.
  const budget = Number(((await spentToday()) + 0.05).toFixed(6));
  const replies = await Promise.all(Array.from({ length: 10 }, (_, index) => reserve(people[index % 2].userId, 0.01, budget)));
  const reasons = replies.map((reply) => reply.data?.reason);
  expect(reasons.filter((reason) => reason === "ok")).toHaveLength(5);
  expect(reasons.filter((reason) => reason === "budget")).toHaveLength(5);

  // Settling one call at a lower real cost frees the difference for the next call.
  const firstId = replies.find((reply) => reply.data?.reason === "ok")?.data?.event_id;
  expect(firstId).toBeTruthy();
  expect((await adminClient().rpc("settle_ai_spend", { p_event_id: firstId, p_actual_usd: 0 })).error).toBeNull();
  expect((await reserve(people[0].userId, 0.01, budget)).data?.reason).toBe("ok");

  // No person, no call.
  expect((await reserve(null, 0.01, 1000)).data?.reason).toBe("user_limit");
});

test("one person cannot use up the whole day", async () => {
  const person = await createStaff("responder");
  const results = [];
  for (let index = 0; index < 4; index += 1) {
    results.push((await reserve(person.userId, 0.01, 1000, 0.03)).data?.reason);
  }
  expect(results).toEqual(["ok", "ok", "ok", "user_limit"]);
});

test("only the server can reserve AI spend", async ({ request }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  expect(url).not.toBe("");
  const headers = { apikey: anonKey, Authorization: `Bearer ${anonKey}` };
  const response = await request.post(`${url}/rest/v1/rpc/reserve_ai_spend`, {
    headers,
    data: { p_user_id: null, p_tool: TOOL, p_usd: 0, p_daily_budget_usd: 1000, p_user_daily_usd: 1000, p_hourly_limit: 100 },
  });
  expect([401, 403, 404]).toContain(response.status());
  const table = await request.get(`${url}/rest/v1/ai_spend_events?select=id`, { headers });
  expect([401, 403, 404]).toContain(table.status());
});
