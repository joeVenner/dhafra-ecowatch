import { describe, expect, it } from "vitest";
import type { AssignableSpot, TeamMember } from "@/lib/supervise/supervise";
import { assignFacts, startOfUaeDay, loadScore, pickedWorker, workersByLoad, workerState } from "@/lib/supervise/workload";

function member(id: string, load: Partial<TeamMember> = {}): TeamMember {
  return { id, email: `${id}@example.test`, nickname: null, role: "responder", assignedOpen: 0, claimed: 0, cleanedToday: 0, cleaned7d: 0, ...load };
}

const spot: AssignableSpot = {
  id: "spot-1",
  status: "open",
  wasteTypes: ["plastic_bag"],
  amount: "medium",
  priorityLevel: "high",
  isHazard: false,
  reportCount: 2,
  firstReportedAt: "2026-12-07T08:00:00Z",
  priorityScore: 80,
  assignedTo: null,
};

describe("workload", () => {
  it("names each worker's state", () => {
    expect(workerState({ claimed: 1, assignedOpen: 0 })).toBe("busy");
    expect(workerState({ claimed: 0, assignedOpen: 2 })).toBe("queued");
    expect(workerState({ claimed: 0, assignedOpen: 0 })).toBe("free");
    expect(loadScore({ claimed: 1, assignedOpen: 1 })).toBe(3);
  });

  it("offers workers only, least busy first, then fewest cleaned today", () => {
    const team = [
      member("busy", { claimed: 1 }),
      member("boss", { role: "supervisor" }),
      member("tired", { cleanedToday: 3 }),
      member("fresh"),
      member("queued", { assignedOpen: 1 }),
    ];
    expect(workersByLoad(team).map((worker) => worker.id)).toEqual(["fresh", "tired", "queued", "busy"]);
  });

  it("gives the AI counts and W labels only, never names or ids", () => {
    const facts = assignFacts(spot, [member("abc", { nickname: "Saeed", claimed: 1 })], new Date("2026-12-09T09:00:00Z"));
    expect(facts).not.toMatch(/abc|Saeed|example/);
    expect(JSON.parse(facts)).toMatchObject({
      spot: { waste_types: ["plastic_bag"], days_waiting: 2 },
      workers: [{ label: "W1", cleaning_now: 1, assigned_open: 0 }],
    });
  });

  it("maps the AI's pick back to a worker, refusing labels past the list and reasons with links", () => {
    const candidates = [member("a"), member("b")];
    const hint = { worker: "W2", reason_en: "Fewest spots.", reason_ar: "أقل عدد." } as const;
    expect(pickedWorker(hint, candidates)?.id).toBe("b");
    expect(pickedWorker({ ...hint, worker: "W3" }, candidates)).toBeNull();
    expect(pickedWorker({ ...hint, reason_en: "Call 050 123 4567" }, candidates)).toBeNull();
  });
});

describe("startOfUaeDay", () => {
  it("turns over at 20:00 UTC, midnight in the UAE", () => {
    expect(startOfUaeDay(new Date("2026-12-09T19:59:59Z")).toISOString()).toBe("2026-12-08T20:00:00.000Z");
    expect(startOfUaeDay(new Date("2026-12-09T20:00:00Z")).toISOString()).toBe("2026-12-09T20:00:00.000Z");
  });
});
