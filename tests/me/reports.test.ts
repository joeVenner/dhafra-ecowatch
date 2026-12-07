import { describe, expect, it } from "vitest";
import { toMyReports, toMyReportStatus, type MyReportRow } from "@/lib/me/reports";

const spot = { status: "open", waste_types: ["plastic_bag"], priority_level: "high", report_count: 2 };

describe("toMyReportStatus", () => {
  it.each([
    ["open", "open"],
    ["claimed", "in_progress"],
    ["pending_review", "in_progress"],
    ["cleaned", "cleaned"],
    ["flagged", "checking"],
    ["deleted", null],
  ])("%s → %s", (input, expected) => {
    expect(toMyReportStatus(input)).toBe(expected);
  });
});

describe("toMyReports", () => {
  it("maps a joined row", () => {
    const rows: MyReportRow[] = [{ created_at: "2026-12-07T10:00:00Z", spot }];
    expect(toMyReports(rows)).toEqual([
      { reportedAt: "2026-12-07T10:00:00Z", status: "open", wasteTypes: ["plastic_bag"], priorityLevel: "high", reportCount: 2 },
    ]);
  });

  it("drops rows without a spot or with unexpected values", () => {
    const rows: MyReportRow[] = [
      { created_at: "2026-12-07T10:00:00Z", spot: null },
      { created_at: "2026-12-07T10:00:00Z", spot: { ...spot, status: "weird" } },
      { created_at: "2026-12-07T10:00:00Z", spot: { ...spot, waste_types: ["unknown_type"] } },
      { created_at: "2026-12-07T10:00:00Z", spot: { ...spot, priority_level: "extreme" } },
    ];
    expect(toMyReports(rows)).toEqual([]);
  });

  it("treats missing waste types as none", () => {
    expect(toMyReports([{ created_at: "x", spot: { ...spot, waste_types: null } }])[0].wasteTypes).toEqual([]);
  });
});
