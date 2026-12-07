import { describe, expect, it } from "vitest";
import { checkAfterPhotoDistance, checkSameLocation, planDecision } from "@/lib/cleanups/decision";

const spot = { lat: 23.0412, lng: 53.7957 };
const metresNorth = (m: number) => ({ lat: spot.lat + m / 111_195, lng: spot.lng });

describe("checkAfterPhotoDistance", () => {
  it("accepts photos near the spot", () => {
    expect(checkAfterPhotoDistance(spot, metresNorth(100), 10)).toEqual({ ok: true });
  });

  it("allows for GPS accuracy, capped at 50 m", () => {
    expect(checkAfterPhotoDistance(spot, metresNorth(190), 45).ok).toBe(true);
    expect(checkAfterPhotoDistance(spot, metresNorth(230), 500)).toEqual({ ok: false, reason: "too_far_from_spot" });
  });
});

describe("checkSameLocation", () => {
  it("asks for a retake when the AI thinks the place differs", () => {
    expect(checkSameLocation(false)).toEqual({ ok: false, reason: "not_same_place" });
    expect(checkSameLocation(true)).toEqual({ ok: true });
  });
});

describe("planDecision", () => {
  it("closes the spot only on a confirmed cleaned verdict, with points", () => {
    expect(planDecision("pending_review", "cleaned", "confirmed")).toEqual({
      ok: true,
      plan: { toStatus: "cleaned", isVerifiedClean: true, responderPoints: 20, reporterPoints: 50 },
    });
  });

  it.each([
    ["cleaned", "disagreed"],
    ["partial", "confirmed"],
    ["partial", "disagreed"],
    ["not_cleaned", "confirmed"],
  ] as const)("reopens the spot for %s + %s, with no points", (verdict, decision) => {
    expect(planDecision("pending_review", verdict, decision)).toEqual({
      ok: true,
      plan: { toStatus: "open", isVerifiedClean: false, responderPoints: 0, reporterPoints: 0 },
    });
  });

  it("rejects a decision on a spot that is not waiting for review", () => {
    expect(planDecision("claimed", "cleaned", "confirmed").ok).toBe(false);
    expect(planDecision("cleaned", "cleaned", "confirmed").ok).toBe(false);
  });
});

describe("checkAfterPhotoDistance edges", () => {
  it("accepts the same point and exactly the limit, rejects just past it", () => {
    expect(checkAfterPhotoDistance(spot, spot, 0).ok).toBe(true);
    expect(checkAfterPhotoDistance(spot, metresNorth(149.9), 0).ok).toBe(true);
    expect(checkAfterPhotoDistance(spot, metresNorth(151), 0).ok).toBe(false);
  });

  it("gives no slack for negative or missing accuracy", () => {
    expect(checkAfterPhotoDistance(spot, metresNorth(160), -20).ok).toBe(false);
    expect(checkAfterPhotoDistance(spot, metresNorth(160), Number.NaN).ok).toBe(false);
  });
});
