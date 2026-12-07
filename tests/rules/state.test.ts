import { describe, expect, it } from "vitest";
import { isClosed, transition, type SpotEvent } from "@/lib/rules/state";
import { CLEANUP_VERDICTS, HUMAN_DECISIONS, SPOT_STATUSES, type SpotStatus } from "@/lib/rules/types";

function to(from: SpotStatus, event: SpotEvent): SpotStatus | null {
  const result = transition(from, event);
  return result.ok ? result.to : null;
}

describe("spot state machine", () => {
  it("follows the golden path to cleaned", () => {
    expect(to("open", { type: "claim" })).toBe("claimed");
    expect(to("claimed", { type: "submit_after_photo" })).toBe("pending_review");
    expect(to("pending_review", { type: "review", aiVerdict: "cleaned", humanDecision: "confirmed" })).toBe("cleaned");
  });

  it("closes only when a human confirms an AI 'cleaned' verdict", () => {
    for (const aiVerdict of CLEANUP_VERDICTS) {
      for (const humanDecision of HUMAN_DECISIONS) {
        const expected = aiVerdict === "cleaned" && humanDecision === "confirmed" ? "cleaned" : "open";
        expect(to("pending_review", { type: "review", aiVerdict, humanDecision })).toBe(expected);
      }
    }
  });

  it("returns a partial clean-up to open", () => {
    expect(to("pending_review", { type: "review", aiVerdict: "partial", humanDecision: "confirmed" })).toBe("open");
  });

  it("lets a responder release a claimed spot", () => {
    expect(to("claimed", { type: "release" })).toBe("open");
  });

  it("allows admin flagging only from open or claimed", () => {
    const flaggable = SPOT_STATUSES.filter((status) => to(status, { type: "flag" }) === "flagged");
    expect(flaggable).toEqual(["open", "claimed"]);
  });

  it.each([
    ["claimed", { type: "claim" }],
    ["cleaned", { type: "claim" }],
    ["open", { type: "submit_after_photo" }],
    ["open", { type: "release" }],
    ["open", { type: "review", aiVerdict: "cleaned", humanDecision: "confirmed" }],
    ["cleaned", { type: "review", aiVerdict: "cleaned", humanDecision: "confirmed" }],
    ["flagged", { type: "flag" }],
  ] as const)("rejects invalid transition from %s", (from, event) => {
    const result = transition(from, event);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain(from);
    }
  });

  it("treats cleaned and flagged as closed", () => {
    expect(SPOT_STATUSES.filter(isClosed)).toEqual(["cleaned", "flagged"]);
  });
});
