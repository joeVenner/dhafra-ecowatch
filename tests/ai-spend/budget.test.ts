import { describe, expect, it, vi } from "vitest";
import type { AiResult } from "@/lib/ai/client";
import { costUsd, settledCostUsd, withAiSpend, type SpendLedger, type TokenPrices } from "@/lib/ai-spend/budget";

const PRICES: TokenPrices = { inputPerMTok: 5, outputPerMTok: 20 };
const LIMITS = { dailyBudgetUsd: 10, userDailyUsd: 2, callsPerUserPerHour: 20 };
const BASE = { userId: "u1", tool: "mission_plan" as const, maxInputTokens: 4000, maxOutputTokens: 1000, prices: PRICES, limits: LIMITS };

function result(inputTokens: number | null, outputTokens: number | null): AiResult<string> {
  return { output: "plan", meta: { model: "m", latencyMs: 10, inputTokens, outputTokens } };
}

function ledger(reply: Awaited<ReturnType<SpendLedger["reserve"]>>): SpendLedger & { settle: ReturnType<typeof vi.fn> } {
  return { reserve: vi.fn().mockResolvedValue(reply), settle: vi.fn().mockResolvedValue(undefined) };
}

describe("costUsd", () => {
  it("prices input and output tokens per million and rounds up to six decimals", () => {
    expect(costUsd(4000, 1000, PRICES)).toBe(0.04);
    expect(costUsd(1, 0, PRICES)).toBe(0.000005);
    expect(costUsd(1, 0, { inputPerMTok: 0.15, outputPerMTok: 0.6 })).toBe(0.000001);
    expect(costUsd(0, 0, PRICES)).toBe(0);
  });

  it("rejects negative token counts", () => {
    expect(() => costUsd(-1, 0, PRICES)).toThrow(RangeError);
  });
});

describe("settledCostUsd", () => {
  it("uses the reported usage, or the reservation when usage is missing", () => {
    expect(settledCostUsd(result(1000, 100).meta, 0.04, PRICES)).toBe(0.007);
    expect(settledCostUsd(result(null, 100).meta, 0.04, PRICES)).toBe(0.04);
  });

  it("never settles a call as free when the provider reports zero or nonsense usage", () => {
    expect(settledCostUsd(result(0, 0).meta, 0.04, PRICES)).toBe(0.04);
    expect(settledCostUsd(result(-5, 10).meta, 0.04, PRICES)).toBe(0.04);
    expect(settledCostUsd(result(Number.NaN, 10).meta, 0.04, PRICES)).toBe(0.04);
  });
});

describe("withAiSpend", () => {
  it("reserves the worst case, runs the call and settles the real cost", async () => {
    const book = ledger({ eventId: 7 });
    const outcome = await withAiSpend(book, BASE, () => Promise.resolve(result(1000, 100)));
    expect(book.reserve).toHaveBeenCalledWith({ userId: "u1", tool: "mission_plan", usd: 0.04, limits: LIMITS });
    expect(book.settle).toHaveBeenCalledWith(7, 0.007);
    expect(outcome).toEqual({ ok: true, result: result(1000, 100), costUsd: 0.007 });
  });

  it("never calls the model when the budget or the person's limit refuses", async () => {
    for (const refused of ["budget", "user_limit"] as const) {
      const book = ledger({ refused });
      const call = vi.fn();
      expect(await withAiSpend(book, BASE, call)).toEqual({ ok: false, reason: refused });
      expect(call).not.toHaveBeenCalled();
      expect(book.settle).not.toHaveBeenCalled();
    }
  });

  it("settles a failed call at its reservation and rethrows", async () => {
    const book = ledger({ eventId: 3 });
    await expect(withAiSpend(book, BASE, () => Promise.reject(new Error("timeout")))).rejects.toThrow("timeout");
    expect(book.settle).toHaveBeenCalledWith(3, 0.04);
  });
});
