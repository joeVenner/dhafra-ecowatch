import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SpendLedger, SpendRefusal } from "@/lib/ai-spend/budget";

interface ReserveRow {
  readonly event_id: number | null;
  readonly reason: string | null;
}

/** The spend ledger on Postgres (reserve_ai_spend / settle_ai_spend, service role only). */
export function createSupabaseSpendLedger(admin: SupabaseClient): SpendLedger {
  return {
    async reserve({ userId, tool, usd, limits }) {
      const { data, error } = await admin
        .rpc("reserve_ai_spend", {
          p_user_id: userId,
          p_tool: tool,
          p_usd: usd,
          p_daily_budget_usd: limits.dailyBudgetUsd,
          p_user_daily_usd: limits.userDailyUsd,
          p_hourly_limit: limits.callsPerUserPerHour,
        })
        .single<ReserveRow>();
      if (error) {
        throw new Error("reserve_ai_spend failed", { cause: error });
      }
      if (data.reason === "ok" && data.event_id !== null) {
        return { eventId: Number(data.event_id) };
      }
      // Anything unexpected refuses: the budget fails closed.
      const refused: SpendRefusal = data.reason === "user_limit" ? "user_limit" : "budget";
      return { refused };
    },
    async settle(eventId, actualUsd) {
      const { error } = await admin.rpc("settle_ai_spend", { p_event_id: eventId, p_actual_usd: actualUsd });
      if (error) {
        // The reservation stays counted at its worst case, so a failed settle only over-counts.
        console.error("[ai-spend] settle failed", { eventId }, error);
      }
    },
  };
}
