import { describe, expect, it } from "vitest";
import { messageForError } from "@/lib/report/client-api";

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

  it("falls back to a generic message", () => {
    expect(messageForError(500, "server_error", undefined)).toBe("errorGeneric");
    expect(messageForError(400, undefined, undefined)).toBe("errorGeneric");
  });
});
