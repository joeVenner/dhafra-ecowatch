import { describe, expect, it } from "vitest";
import { HAZARD_STEPS } from "@/lib/content/mission-safety";
import { briefingFacts, missionResponseSchema, toMissionResponse } from "@/lib/mission/briefing";
import { MAPS_STOPS_PER_LINK, MISSION_MAX_STOPS, mapsLinks, planMission, type MissionSpot } from "@/lib/mission/plan";

const START = { lat: 23.0, lng: 53.7 };

function spot(id: string, overrides: Partial<MissionSpot> = {}): MissionSpot {
  return {
    id,
    lat: 23.0,
    lng: 53.7,
    priorityLevel: "medium",
    priorityScore: 50,
    wasteTypes: ["plastic_bag"],
    amount: "small",
    animalRisk: "medium",
    isHazard: false,
    ...overrides,
  };
}

describe("planMission", () => {
  it("visits urgent spots first, each group nearest-next from the start", () => {
    const plan = planMission(
      [
        spot("far-urgent", { lat: 23.1, priorityLevel: "critical", priorityScore: 90 }),
        spot("near-normal", { lat: 23.001, priorityScore: 40 }),
        spot("near-urgent", { lat: 23.02, priorityLevel: "high", priorityScore: 70 }),
        spot("mid-normal", { lat: 23.05, priorityScore: 30 }),
      ],
      START,
    );
    expect(plan.stops.map((stop) => stop.spot.id)).toEqual(["near-urgent", "far-urgent", "mid-normal", "near-normal"]);
    expect(plan.stops[0].legMeters).toBeGreaterThan(2000);
    expect(plan.totalMeters).toBe(plan.stops.reduce((sum, stop) => sum + (stop.legMeters ?? 0), 0));
  });

  it("keeps the highest-priority spots when there are too many", () => {
    const spots = Array.from({ length: MISSION_MAX_STOPS + 3 }, (_, index) => spot(`s${index}`, { priorityScore: index }));
    const plan = planMission(spots, START);
    expect(plan.stops).toHaveLength(MISSION_MAX_STOPS);
    expect(plan.leftOut).toBe(3);
    expect(plan.stops.map((stop) => stop.spot.priorityScore)).not.toContain(0);
  });

  it("keeps a run within reach of its start, even when urgent spots are far away", () => {
    const plan = planMission([spot("far", { lat: 23.5, priorityLevel: "critical", priorityScore: 99 }), spot("near", { lat: 23.01 })], START);
    expect(plan.stops.map((stop) => stop.spot.id)).toEqual(["near"]);
    expect(plan.leftOut).toBe(0);
    expect(plan.outOfRange).toBe(1);
    const anchored = planMission([spot("far", { lat: 23.5, priorityLevel: "critical", priorityScore: 99 }), spot("near", { lat: 23.01 })], null);
    expect(anchored.stops.map((stop) => stop.spot.id)).toEqual(["far"]);
    expect(anchored.hasStart).toBe(false);
  });

  it("estimates bags from the top of each amount range and never fewer than two people", () => {
    const small = planMission([spot("a")], START);
    expect(small.bags).toBe(1);
    expect(small.people).toBe(2);
    const big = planMission([spot("a", { amount: "large" }), spot("b", { amount: "large" }), spot("c", { amount: null })], START);
    expect(big.bags).toBe(25);
    expect(big.hasUnknownAmount).toBe(true);
    expect(big.people).toBe(4);
  });

  it("adds kit for the waste found and the fixed hazard steps only when needed", () => {
    const calm = planMission([spot("a", { wasteTypes: ["glass", "rope_or_net"] })], START);
    const kitText = calm.kit.map((item) => item.en).join(" ");
    expect(kitText).toContain("cut-resistant");
    expect(kitText).toContain("rope");
    expect(calm.hasHazard).toBe(false);
    expect(calm.safetySteps).not.toContain(HAZARD_STEPS[0]);
    const risky = planMission([spot("a", { isHazard: true })], START);
    expect(risky.hasHazard).toBe(true);
    expect(risky.bags).toBe(0);
    expect(calm.safetySteps.some((step) => step.en.includes("999"))).toBe(true);
    expect(risky.safetySteps.slice(0, HAZARD_STEPS.length)).toEqual(HAZARD_STEPS);
  });

  it("works without a start: the first stop has no leg and Maps starts from the phone", () => {
    const plan = planMission([spot("a"), spot("b", { lat: 23.01 })], null);
    expect(plan.stops[0].legMeters).toBeNull();
    expect(plan.mapsLinks[0]).not.toContain("origin=");
  });

  it("returns an empty plan for no spots", () => {
    const plan = planMission([], START);
    expect(plan.stops).toEqual([]);
    expect(plan.mapsLinks).toEqual([]);
    expect(plan.people).toBe(2);
  });
});

describe("mapsLinks", () => {
  it("splits long routes into links of at most three waypoints plus a destination", () => {
    const stops = Array.from({ length: 6 }, (_, index) => ({ lat: 23 + index / 100, lng: 53.7 }));
    const links = mapsLinks(stops, START);
    expect(links).toHaveLength(Math.ceil(6 / MAPS_STOPS_PER_LINK));
    const first = new URL(links[0]).searchParams;
    expect(first.get("api")).toBe("1");
    expect(first.get("origin")).toBe("23.000000,53.700000");
    expect(first.get("waypoints")?.split("|")).toHaveLength(3);
    expect(first.get("destination")).toBe("23.030000,53.700000");
    const second = new URL(links[1]).searchParams;
    expect(second.get("origin")).toBe("23.030000,53.700000");
    expect(second.get("waypoints")?.split("|")).toHaveLength(1);
  });
});

describe("briefing facts and response", () => {
  it("tells the AI no coordinates, ids or free text", () => {
    const plan = planMission([spot("secret-id", { lat: 23.123456, lng: 53.654321 })], START);
    const facts = briefingFacts(plan);
    expect(facts).not.toContain("secret-id");
    expect(facts).not.toContain("23.12");
    expect(facts).not.toContain("53.65");
    expect(JSON.parse(facts).stops[0]).toMatchObject({ stop: 1, priority: "medium", amount: "small", bags: 1 });
  });

  it("drops AI notes for stops that do not exist and keeps one per stop", () => {
    const plan = planMission([spot("a"), spot("b", { lat: 23.01 })], START);
    const response = toMissionResponse(
      plan,
      {
        model: "m",
        output: {
          summary_en: "Two stops.",
          summary_ar: "موقعان.",
          stop_notes: [
            { stop: 1, en: "first", ar: "أول" },
            { stop: 1, en: "again", ar: "مرة أخرى" },
            { stop: 9, en: "ghost", ar: "وهمي" },
            { stop: 2, en: "Call 0501234567 or see www.example.com", ar: "اتصل" },
          ],
        },
      },
      "ready",
    );
    expect(response.stops.map((stop) => stop.note?.en ?? null)).toEqual(["first", null]);
    expect(missionResponseSchema.parse(response)).toEqual(response);
    expect(toMissionResponse(plan, null, "budget").briefing).toBeNull();
  });
});
