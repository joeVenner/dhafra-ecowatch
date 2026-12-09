import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { TeamMember } from "./supervise";
import { startOfUaeDay } from "./workload";

interface TeamRow {
  readonly id: string;
  readonly email: string | null;
  readonly nickname: string | null;
  readonly role: TeamMember["role"];
  readonly assigned_open: number;
  readonly claimed: number;
  readonly cleaned_7d: number;
}


/** Active staff with their load, plus verified clean-ups since midnight in the UAE. */
export async function loadTeam(db: SupabaseClient, now: Date): Promise<TeamMember[]> {
  const [team, today] = await Promise.all([
    db.rpc("supervise_team"),
    db
      .from("cleanups")
      .select("responder_id")
      .eq("human_verdict", "confirmed")
      .eq("ai_verdict", "cleaned")
      .gte("decided_at", startOfUaeDay(now).toISOString())
      // Supabase returns at most 1000 rows; past that "today" would undercount (see docs/decisions.md).
      .limit(1000),
  ]);
  if (team.error) {
    throw new Error(`supervise_team failed: ${team.error.message}`);
  }
  if (today.error) {
    throw new Error(`cleanups today failed: ${today.error.message}`);
  }
  const todayById = new Map<string, number>();
  for (const row of (today.data ?? []) as { responder_id: string | null }[]) {
    if (row.responder_id) {
      todayById.set(row.responder_id, (todayById.get(row.responder_id) ?? 0) + 1);
    }
  }
  return ((team.data ?? []) as TeamRow[]).map((row) => ({
    id: row.id,
    email: row.email,
    nickname: row.nickname,
    role: row.role,
    assignedOpen: row.assigned_open,
    claimed: row.claimed,
    cleanedToday: todayById.get(row.id) ?? 0,
    cleaned7d: row.cleaned_7d,
  }));
}
