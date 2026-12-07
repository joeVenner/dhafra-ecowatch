import { isValidLatLng, type LatLng } from "./geo";
import type { Plausibility } from "./types";

/**
 * Deterministic plausibility checks (spec section 8.6).
 * Wording shown to users must never claim these checks prove a photo is genuine.
 */

export interface CaptureCheckConfig {
  readonly maxCaptureAgeS: number;
  readonly maxGpsAccuracyM: number;
}

export interface CaptureCheckInput {
  readonly capturedAt: Date;
  readonly receivedAt: Date;
  readonly location: LatLng | null;
  readonly gpsAccuracyM: number | null;
}

export type CaptureRejection =
  | "capture_too_old"
  | "capture_in_future"
  | "invalid_capture_time"
  | "gps_missing"
  | "gps_inaccurate";

export type CaptureCheckResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: CaptureRejection };

/** Phone clocks drift; allow this much "future" before rejecting. */
const CLOCK_SKEW_TOLERANCE_MS = 60_000;

function assertValidConfig(config: CaptureCheckConfig): void {
  // Fail fast: a NaN limit (unparsed env var) would make every comparison false and let every photo pass.
  if (!Number.isFinite(config.maxCaptureAgeS) || config.maxCaptureAgeS <= 0) {
    throw new RangeError(`maxCaptureAgeS must be a positive number, got ${config.maxCaptureAgeS}`);
  }
  if (!Number.isFinite(config.maxGpsAccuracyM) || config.maxGpsAccuracyM <= 0) {
    throw new RangeError(`maxGpsAccuracyM must be a positive number, got ${config.maxGpsAccuracyM}`);
  }
}

/** @throws RangeError when the config limits are not positive finite numbers. */
export function checkCapture(input: CaptureCheckInput, config: CaptureCheckConfig): CaptureCheckResult {
  assertValidConfig(config);
  const capturedMs = input.capturedAt.getTime();
  const receivedMs = input.receivedAt.getTime();
  if (Number.isNaN(capturedMs) || Number.isNaN(receivedMs)) {
    return { ok: false, reason: "invalid_capture_time" };
  }
  if (capturedMs - receivedMs > CLOCK_SKEW_TOLERANCE_MS) {
    return { ok: false, reason: "capture_in_future" };
  }
  if (receivedMs - capturedMs > config.maxCaptureAgeS * 1000) {
    return { ok: false, reason: "capture_too_old" };
  }
  const hasUsableFix =
    input.location !== null &&
    isValidLatLng(input.location) &&
    input.gpsAccuracyM !== null &&
    Number.isFinite(input.gpsAccuracyM) &&
    input.gpsAccuracyM >= 0;
  if (!hasUsableFix || input.gpsAccuracyM === null) {
    return { ok: false, reason: "gps_missing" };
  }
  if (input.gpsAccuracyM > config.maxGpsAccuracyM) {
    return { ok: false, reason: "gps_inaccurate" };
  }
  return { ok: true };
}

/**
 * What to do with the AI's plausibility answer:
 * - "retake": photo of a screen or too blurry; ask for a new photo.
 * - "accept_flagged": no waste found; keep it, low priority, admin review.
 * - "accept": normal report.
 */
export type AiPlausibilityAction = "accept" | "accept_flagged" | "retake";

export function aiPlausibilityAction(plausibility: Plausibility, wastePresent: boolean): AiPlausibilityAction {
  if (plausibility === "screen_or_print" || plausibility === "too_blurry") {
    return "retake";
  }
  if (plausibility === "not_waste" || !wastePresent) {
    return "accept_flagged";
  }
  return "accept";
}
