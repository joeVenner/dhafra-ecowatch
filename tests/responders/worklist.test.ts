import { describe, expect, it } from "vitest";
import { buildWorklist, directionsUrl, type SpotRow } from "@/lib/responders/worklist";

const row = (overrides: Partial<SpotRow> & { id: string }): SpotRow => ({
  status: "open",
  waste_types: ["plastic_bag"],
  amount: "small",
  animal_risk: "medium",
  priority_level: "medium",
  priority_score: 50,
  priority_reasons: [{ code: "animal_risk", text: { en: "Risk", ar: "خطر" } }],
  is_hazard: false,
  needs_review: false,
  report_count: 1,
  first_reported_at: "2026-12-07T10:00:00Z",
  claimed_by: null,
  ...overrides,
});

const coords = (ids: string[]) => new Map(ids.map((id) => [id, { lat: 23.04, lng: 53.79 }]));
const ME = "me";

describe("buildWorklist", () => {
  it("sorts by priority, then score, then age", () => {
    const rows = [
      row({ id: "a", priority_level: "low", priority_score: 90 }),
      row({ id: "b", priority_level: "critical", priority_score: 10 }),
      row({ id: "c", priority_level: "medium", priority_score: 60, first_reported_at: "2026-12-07T12:00:00Z" }),
      row({ id: "d", priority_level: "medium", priority_score: 60, first_reported_at: "2026-12-07T09:00:00Z" }),
    ];
    const { spots } = buildWorklist(rows, coords(["a", "b", "c", "d"]), new Map(), ME, false);
    expect(spots.map((s) => s.id)).toEqual(["b", "d", "c", "a"]);
  });

  it("puts my claimed spots first and sets the allowed actions", () => {
    const rows = [
      row({ id: "open", priority_level: "critical" }),
      row({ id: "mine", status: "claimed", claimed_by: ME, priority_level: "low" }),
      row({ id: "theirs", status: "claimed", claimed_by: "someone" }),
    ];
    const { spots } = buildWorklist(rows, coords(["open", "mine", "theirs"]), new Map(), ME, false);
    expect(spots[0]).toMatchObject({ id: "mine", isClaimedByMe: true, canClaim: false, canRelease: true });
    expect(spots.find((s) => s.id === "open")).toMatchObject({ canClaim: true, canRelease: false });
    expect(spots.find((s) => s.id === "theirs")).toMatchObject({ canClaim: false, canRelease: false });
  });

  it("puts spots assigned to me after my claims and before the rest", () => {
    const rows = [
      row({ id: "critical", priority_level: "critical" }),
      row({ id: "assigned", priority_level: "low", assigned_to: ME }),
      row({ id: "mine", status: "claimed", claimed_by: ME, priority_level: "low" }),
      row({ id: "other-assigned", priority_level: "high", assigned_to: "someone" }),
    ];
    const { spots } = buildWorklist(rows, coords(["critical", "assigned", "mine", "other-assigned"]), new Map(), ME, false);
    expect(spots.map((spot) => spot.id)).toEqual(["mine", "assigned", "critical", "other-assigned"]);
    expect(spots[1]).toMatchObject({ isAssignedToMe: true });
    expect(spots[3]).toMatchObject({ isAssignedToMe: false });
  });

  it("ranks a spot claimed by me as mine even if also assigned, and one claimed by someone else after my assignments", () => {
    const rows = [
      row({ id: "assigned-taken", status: "claimed", claimed_by: "someone", assigned_to: ME, priority_level: "critical" }),
      row({ id: "mine-and-assigned", status: "claimed", claimed_by: ME, assigned_to: ME, priority_level: "low" }),
      row({ id: "plain", priority_level: "critical" }),
    ];
    const { spots } = buildWorklist(rows, coords(["assigned-taken", "mine-and-assigned", "plain"]), new Map(), ME, false);
    expect(spots.map((spot) => spot.id)).toEqual(["mine-and-assigned", "assigned-taken", "plain"]);
  });

  it("lets an admin release anyone's claim", () => {
    const { spots } = buildWorklist([row({ id: "x", status: "claimed", claimed_by: "someone" })], coords(["x"]), new Map(), ME, true);
    expect(spots[0].canRelease).toBe(true);
  });

  it("skips spots without coordinates or with unknown values", () => {
    const rows = [row({ id: "ok" }), row({ id: "nocoord" }), row({ id: "bad", waste_types: ["unicorn"] })];
    const result = buildWorklist(rows, coords(["ok", "bad"]), new Map(), ME, false);
    expect(result.spots.map((s) => s.id)).toEqual(["ok"]);
    expect(result.skippedIds).toEqual(["nocoord", "bad"]);
  });

  it("attaches photo URLs and tolerates malformed reasons", () => {
    const { spots } = buildWorklist([row({ id: "p", priority_reasons: null })], coords(["p"]), new Map([["p", "https://signed"]]), ME, false);
    expect(spots[0]).toMatchObject({ photoUrl: "https://signed", priorityReasons: [] });
  });
});

describe("directionsUrl", () => {
  it("builds a maps directions link with fixed precision", () => {
    expect(directionsUrl(23.0412345678, 53.79)).toBe("https://www.google.com/maps/dir/?api=1&destination=23.041235,53.790000");
  });
});

describe("buildWorklist truncation", () => {
  it("cuts to 200 after sorting, so a critical spot with a low score survives", () => {
    const rows = Array.from({ length: 250 }, (_, index) => row({ id: `s${String(index).padStart(3, "0")}`, priority_level: "medium", priority_score: 90 }));
    rows.push(row({ id: "crit", priority_level: "critical", priority_score: 1 }));
    const { spots, isTruncated } = buildWorklist(rows, coords(rows.map((r) => r.id)), new Map(), ME, false);
    expect(spots).toHaveLength(200);
    expect(spots[0].id).toBe("crit");
    expect(isTruncated).toBe(true);
  });
});
