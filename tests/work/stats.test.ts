import { describe, expect, it } from "vitest";
import { summarizeCleanups } from "@/lib/work/stats";

describe("summarizeCleanups", () => {
  it("counts only confirmed AI-cleaned clean-ups and sums their impact", () => {
    expect(
      summarizeCleanups([
        { ai_verdict: "cleaned", human_verdict: "confirmed", kg_removed: "2.25", bags_filled: 1 },
        { ai_verdict: "cleaned", human_verdict: "confirmed", kg_removed: 1, bags_filled: null },
        { ai_verdict: "partial", human_verdict: "confirmed", kg_removed: 9, bags_filled: 9 },
        { ai_verdict: "cleaned", human_verdict: "disagreed", kg_removed: 9, bags_filled: 9 },
        { ai_verdict: "cleaned", human_verdict: null, kg_removed: 9, bags_filled: 9 },
      ]),
    ).toEqual({ cleanups: 2, kgRemoved: 3.3, bagsFilled: 1 });
  });

  it("treats an unreadable kg value as zero", () => {
    expect(summarizeCleanups([{ ai_verdict: "cleaned", human_verdict: "confirmed", kg_removed: "abc", bags_filled: 2 }])).toEqual({ cleanups: 1, kgRemoved: 0, bagsFilled: 2 });
  });

  it("is all zeros for a new worker", () => {
    expect(summarizeCleanups([])).toEqual({ cleanups: 0, kgRemoved: 0, bagsFilled: 0 });
  });
});
