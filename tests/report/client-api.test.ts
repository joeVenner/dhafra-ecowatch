import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmReport, messageForError, ReportApiError, type ConfirmInput } from "@/lib/report/client-api";

describe("messageForError", () => {
  it.each([
    ["capture_too_old", "errorTooOld"],
    ["gps_inaccurate", "errorGps"],
    ["gps_missing", "errorGps"],
    ["screen_or_print", "errorScreen"],
    ["too_blurry", "errorBlurry"],
    [undefined, "errorRetake"],
  ] as const)("maps retake reason %s to %s", (detail, key) => {
    expect(messageForError(422, "retake_photo", detail)).toBe(key);
  });

  it("maps rate limits and AI outages", () => {
    expect(messageForError(429, "rate_limited", undefined)).toBe("errorRateLimited");
    expect(messageForError(503, "ai_unavailable", undefined)).toBe("errorAiUnavailable");
  });

  it.each([
    [409, "conflict", "email_taken", "errorEmailTaken"],
    [409, "conflict", "last_admin", "errorLastAdmin"],
    [409, "conflict", "not_provisioned", "errorNotProvisioned"],
    [409, "conflict", undefined, "errorConflict"],
    [403, "forbidden", "cannot_change_self", "errorCannotChangeSelf"],
    [400, "invalid_request", "invalid_assignee", "errorInvalidAssignee"],
    [403, "forbidden", "account_disabled", "errorAccountDisabled"],
    [403, "forbidden", "staff_account_required", "errorStaffAccountRequired"],
  ] as const)("maps %i %s/%s to %s", (status, error, detail, key) => {
    expect(messageForError(status, error, detail)).toBe(key);
  });

  it("falls back to a generic message", () => {
    expect(messageForError(500, "server_error", undefined)).toBe("errorGeneric");
    expect(messageForError(400, undefined, undefined)).toBe("errorGeneric");
  });
});

describe("confirmReport response handling", () => {
  const input: ConfirmInput = { wastePresent: true, wasteTypes: ["plastic_bag"], amount: "small", useForTraining: false };
  const respond = (status: number, body: unknown) =>
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));

  afterEach(() => vi.restoreAllMocks());

  it("returns a valid result", async () => {
    respond(200, { spotId: "s1", merged: false, reportCount: 1, isHazard: false, pointsAwarded: 10 });
    await expect(confirmReport("tok", "r1", input)).resolves.toMatchObject({ spotId: "s1", pointsAwarded: 10 });
  });

  it("rejects a malformed success body with a generic error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    respond(200, { spotId: 42 });
    await expect(confirmReport("tok", "r1", input)).rejects.toMatchObject({ messageKey: "errorGeneric", status: 200 });
  });

  it("maps a server error code", async () => {
    respond(429, { error: "rate_limited" });
    await expect(confirmReport("tok", "r1", input)).rejects.toMatchObject({ messageKey: "errorRateLimited" });
  });

  it("reports a network failure", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
    await expect(confirmReport("tok", "r1", input)).rejects.toBeInstanceOf(ReportApiError);
    await expect(confirmReport("tok", "r1", input)).rejects.toMatchObject({ messageKey: "errorNetwork", status: 0 });
  });
});

describe("clean-up retake reasons", () => {
  it("maps distance and same-place problems", () => {
    expect(messageForError(422, "retake_photo", "too_far_from_spot")).toBe("errorTooFar");
    expect(messageForError(422, "retake_photo", "not_same_place")).toBe("errorNotSamePlace");
  });

  it("maps conflicts", () => {
    expect(messageForError(409, "conflict", "already_decided")).toBe("errorConflict");
  });
});
