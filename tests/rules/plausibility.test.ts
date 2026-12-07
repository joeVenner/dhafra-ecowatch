import { describe, expect, it } from "vitest";
import { aiPlausibilityAction, checkCapture, type CaptureCheckInput } from "@/lib/rules/plausibility";

const config = { maxCaptureAgeS: 120, maxGpsAccuracyM: 100 };
const receivedAt = new Date("2026-12-12T10:00:00Z");
const valid: CaptureCheckInput = {
  capturedAt: new Date("2026-12-12T09:59:30Z"),
  receivedAt,
  location: { lat: 23.1, lng: 53.8 },
  gpsAccuracyM: 12,
};

const secondsBefore = (s: number): Date => new Date(receivedAt.getTime() - s * 1000);

describe("checkCapture", () => {
  it("accepts a fresh capture with good GPS", () => {
    expect(checkCapture(valid, config)).toEqual({ ok: true });
  });

  it("accepts a capture exactly at the age limit and rejects one past it", () => {
    expect(checkCapture({ ...valid, capturedAt: secondsBefore(120) }, config).ok).toBe(true);
    expect(checkCapture({ ...valid, capturedAt: secondsBefore(121) }, config)).toEqual({ ok: false, reason: "capture_too_old" });
  });

  it("tolerates small clock skew but rejects captures far in the future", () => {
    expect(checkCapture({ ...valid, capturedAt: secondsBefore(-30) }, config).ok).toBe(true);
    expect(checkCapture({ ...valid, capturedAt: secondsBefore(-90) }, config)).toEqual({ ok: false, reason: "capture_in_future" });
  });

  it("rejects an invalid date", () => {
    expect(checkCapture({ ...valid, capturedAt: new Date("not a date") }, config)).toEqual({ ok: false, reason: "invalid_capture_time" });
    expect(checkCapture({ ...valid, receivedAt: new Date("not a date") }, config)).toEqual({ ok: false, reason: "invalid_capture_time" });
  });

  it("throws instead of failing open on a bad config", () => {
    expect(() => checkCapture(valid, { ...config, maxCaptureAgeS: Number.NaN })).toThrow(RangeError);
    expect(() => checkCapture(valid, { ...config, maxGpsAccuracyM: Number.NaN })).toThrow(RangeError);
    expect(() => checkCapture(valid, { ...config, maxGpsAccuracyM: 0 })).toThrow(RangeError);
  });

  it("rejects missing or invalid GPS", () => {
    expect(checkCapture({ ...valid, location: null }, config)).toEqual({ ok: false, reason: "gps_missing" });
    expect(checkCapture({ ...valid, gpsAccuracyM: null }, config)).toEqual({ ok: false, reason: "gps_missing" });
    expect(checkCapture({ ...valid, location: { lat: 91, lng: 0 } }, config)).toEqual({ ok: false, reason: "gps_missing" });
    expect(checkCapture({ ...valid, gpsAccuracyM: -1 }, config)).toEqual({ ok: false, reason: "gps_missing" });
    expect(checkCapture({ ...valid, gpsAccuracyM: Number.NaN }, config)).toEqual({ ok: false, reason: "gps_missing" });
  });

  it("accepts accuracy at the limit and rejects worse", () => {
    expect(checkCapture({ ...valid, gpsAccuracyM: 100 }, config).ok).toBe(true);
    expect(checkCapture({ ...valid, gpsAccuracyM: 101 }, config)).toEqual({ ok: false, reason: "gps_inaccurate" });
  });
});

describe("aiPlausibilityAction", () => {
  it("asks for a retake on screens, prints and blurry photos", () => {
    expect(aiPlausibilityAction("screen_or_print", true)).toBe("retake");
    expect(aiPlausibilityAction("too_blurry", true)).toBe("retake");
  });

  it("accepts but flags photos without waste", () => {
    expect(aiPlausibilityAction("not_waste", false)).toBe("accept_flagged");
    expect(aiPlausibilityAction("ok", false)).toBe("accept_flagged");
  });

  it("accepts normal reports", () => {
    expect(aiPlausibilityAction("ok", true)).toBe("accept");
  });
});
