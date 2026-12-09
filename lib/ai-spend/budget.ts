import type { AiCallMeta, AiResult } from "@/lib/ai/client";

/**
 * Dollar budget for the newer AI tools (mission planner, hotspots, assistant). Each call
 * reserves its worst case before it runs and settles the real cost after, so concurrent calls
 * can never overspend the day. Reporting and clean-up checks keep their own call cap and are
 * never blocked by this budget: the core loop must work even when the extras are paused.
 */

/** Price of one model in US dollars per million tokens. */
export interface TokenPrices {
  readonly inputPerMTok: number;
  readonly outputPerMTok: number;
}

export interface SpendLimits {
  readonly dailyBudgetUsd: number;
  /** One person's share of the day, so a single account cannot use it up for everyone. */
  readonly userDailyUsd: number;
  readonly callsPerUserPerHour: number;
}

export type SpendTool = "mission_plan" | "hotspots" | "assistant" | "assign_hint";

export type SpendRefusal = "user_limit" | "budget";

export type SpendOutcome<T> =
  | { readonly ok: true; readonly result: AiResult<T>; readonly costUsd: number }
  | { readonly ok: false; readonly reason: SpendRefusal };

/** The database side, injected so the logic is testable without Postgres. */
export interface SpendLedger {
  reserve(input: {
    readonly userId: string;
    readonly tool: SpendTool;
    readonly usd: number;
    readonly limits: SpendLimits;
  }): Promise<{ readonly eventId: number } | { readonly refused: SpendRefusal }>;
  settle(eventId: number, actualUsd: number): Promise<void>;
}

const TOKENS_PER_MILLION = 1_000_000;
/** Ledger columns are numeric(10, 6): round up so rounding never hides spend. */
const USD_DECIMALS = 6;

function roundUpUsd(value: number): number {
  const factor = 10 ** USD_DECIMALS;
  // The small offset stops float noise (0.1 + 0.2) from rounding up a whole micro-dollar.
  return Math.max(0, Math.ceil(value * factor - 1e-9) / factor);
}

/** Cost of a call from its token counts. */
export function costUsd(inputTokens: number, outputTokens: number, prices: TokenPrices): number {
  if (inputTokens < 0 || outputTokens < 0) {
    throw new RangeError("token counts cannot be negative");
  }
  return roundUpUsd((inputTokens * prices.inputPerMTok + outputTokens * prices.outputPerMTok) / TOKENS_PER_MILLION);
}

/**
 * Real cost from the call's usage, or the reservation when the usage is missing, zero or
 * nonsense: an unknown cost is counted at its worst case, never as free (security audit
 * 2026-12-09: providers can report 0/0 on partial replies).
 */
export function settledCostUsd(meta: AiCallMeta, reservedUsd: number, prices: TokenPrices): number {
  const { inputTokens, outputTokens } = meta;
  const isUsable =
    inputTokens !== null && outputTokens !== null && Number.isFinite(inputTokens) && Number.isFinite(outputTokens) && inputTokens >= 0 && outputTokens >= 0 && inputTokens + outputTokens > 0;
  if (!isUsable) {
    return reservedUsd;
  }
  return costUsd(inputTokens, outputTokens, prices);
}

/**
 * Runs one budgeted AI call: reserve the worst case, call, settle the real cost.
 * A failed call is settled at its reservation (the provider may still bill a partial call)
 * and the error is rethrown for the route to map.
 */
export async function withAiSpend<T>(
  ledger: SpendLedger,
  input: {
    readonly userId: string;
    readonly tool: SpendTool;
    /** Must bound the real prompt, and the call must send maxOutputTokens as its output cap. */
    readonly maxInputTokens: number;
    readonly maxOutputTokens: number;
    readonly prices: TokenPrices;
    readonly limits: SpendLimits;
  },
  call: () => Promise<AiResult<T>>,
): Promise<SpendOutcome<T>> {
  const reservedUsd = costUsd(input.maxInputTokens, input.maxOutputTokens, input.prices);
  const reservation = await ledger.reserve({ userId: input.userId, tool: input.tool, usd: reservedUsd, limits: input.limits });
  if ("refused" in reservation) {
    return { ok: false, reason: reservation.refused };
  }
  let result: AiResult<T>;
  try {
    result = await call();
  } catch (error) {
    await ledger.settle(reservation.eventId, reservedUsd);
    throw error;
  }
  const actualUsd = settledCostUsd(result.meta, reservedUsd, input.prices);
  await ledger.settle(reservation.eventId, actualUsd);
  return { ok: true, result, costUsd: actualUsd };
}
