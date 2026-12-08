import { describe, expect, it } from "vitest";
import { actionsFor, assignBodySchema, reviewBodySchema, reviewReasonFor, sortSpotsToAssign, superviseOutcome } from "@/lib/supervise/supervise";

describe("reviewReasonFor", () => {
  it.each([
    ["flagged", false, "hidden"],
    ["flagged", true, "hidden"],
    ["cleaned", true, "doubtful_cleanup"],
    ["open", true, "ai_unsure"],
    ["claimed", true, "ai_unsure"],
    ["pending_review", true, "ai_unsure"],
    ["open", false, null],
    ["cleaned", false, null],
  ] as const)("%s with needs_review=%s is %s", (status, needsReview, reason) => {
    expect(reviewReasonFor(status, needsReview)).toBe(reason);
  });
});

describe("actionsFor", () => {
  it("offers only the actions the database accepts", () => {
    expect(actionsFor("hidden", "flagged")).toEqual(["unflag"]);
    expect(actionsFor("doubtful_cleanup", "cleaned")).toEqual(["approve", "reopen"]);
    expect(actionsFor("ai_unsure", "open")).toEqual(["approve", "flag"]);
    expect(actionsFor("ai_unsure", "pending_review")).toEqual(["approve"]);
  });
});

describe("sortSpotsToAssign", () => {
  it("puts unassigned first, then higher priority, then older", () => {
    const spot = (id: string, assignedTo: string | null, priorityScore: number, firstReportedAt: string) => ({ id, assignedTo, priorityScore, firstReportedAt });
    const sorted = sortSpotsToAssign([
      spot("assigned-high", "w", 90, "2026-12-01"),
      spot("free-low", null, 10, "2026-12-01"),
      spot("free-high-new", null, 80, "2026-12-05"),
      spot("free-high-old", null, 80, "2026-12-02"),
    ]);
    expect(sorted.map((entry) => entry.id)).toEqual(["free-high-old", "free-high-new", "free-low", "assigned-high"]);
  });
});

describe("request bodies", () => {
  it("accepts a worker id or null, nothing else", () => {
    expect(assignBodySchema.safeParse({ assigneeId: "5f0c1a43-8f5e-4b5f-9a2a-1c3e5d7f9b11" }).success).toBe(true);
    expect(assignBodySchema.safeParse({ assigneeId: null }).success).toBe(true);
    expect(assignBodySchema.safeParse({ assigneeId: "bob" }).success).toBe(false);
    expect(assignBodySchema.safeParse({ assigneeId: null, extra: 1 }).success).toBe(false);
  });

  it("accepts only known review actions", () => {
    expect(reviewBodySchema.safeParse({ action: "reopen" }).success).toBe(true);
    expect(reviewBodySchema.safeParse({ action: "delete" }).success).toBe(false);
  });
});

describe("superviseOutcome", () => {
  it.each([
    ["ok", { ok: true }],
    ["forbidden", { ok: false, code: "forbidden", detail: "not_reviewer" }],
    ["not_found", { ok: false, code: "not_found" }],
    ["not_assignable", { ok: false, code: "conflict", detail: "wrong_status" }],
    ["wrong_status", { ok: false, code: "conflict", detail: "wrong_status" }],
    ["invalid_assignee", { ok: false, code: "invalid_request", detail: "invalid_assignee" }],
    ["surprise", { ok: false, code: "server_error" }],
  ] as const)("maps %s", (result, outcome) => {
    expect(superviseOutcome(result)).toEqual(outcome);
  });
});
