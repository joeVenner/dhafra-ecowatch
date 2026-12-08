import { describe, expect, it } from "vitest";
import { csvCell, EXPORT_COLUMNS, toCsv, toExportDate, toGeoJson } from "@/lib/export/format";
import type { PublicSpot } from "@/lib/public/spots";

const spot: PublicSpot = {
  status: "cleaned",
  wasteTypes: ["plastic_bag", "glass"],
  amount: "small",
  animalRisk: "high",
  priorityLevel: "high",
  reportCount: 2,
  lat: 23.041,
  lng: 53.796,
  firstReportedAt: "2026-12-07T10:00:00Z",
  cleanedAt: "2026-12-07T14:00:00Z",
  kgRemoved: 2.5,
  bagsFilled: null,
  isSample: false,
};

describe("csvCell", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell('a,"b"\nc')).toBe('"a,""b""\nc"');
  });
  it("neutralises formula-like text", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@cmd")).toBe("'@cmd");
  });
  it("writes numbers plainly and nulls or non-finite numbers as empty", () => {
    expect(csvCell(-1.5)).toBe("-1.5");
    expect(csvCell(null)).toBe("");
    expect(csvCell(Number.NaN)).toBe("");
  });
});

describe("toCsv", () => {
  it("writes a header and one row per spot", () => {
    const lines = toCsv([spot]).trimEnd().split("\r\n");
    expect(lines[0]).toBe(EXPORT_COLUMNS.join(","));
    expect(lines[1]).toBe("cleaned,23.041,53.796,plastic_bag;glass,small,high,high,2,2026-12-07,2026-12-07,2.5,,no");
  });
  it("writes only the header for no spots", () => {
    expect(toCsv([])).toBe(`${EXPORT_COLUMNS.join(",")}\r\n`);
  });
});

describe("toGeoJson", () => {
  it("puts longitude first and keeps only public properties", () => {
    const collection = toGeoJson([spot]);
    expect(collection.features[0].geometry.coordinates).toEqual([53.796, 23.041]);
    expect(Object.keys(collection.features[0].properties).sort()).toEqual(EXPORT_COLUMNS.filter((column) => column !== "lat" && column !== "lng").sort());
  });
});

describe("toExportDate", () => {
  it("keeps only the UTC date", () => {
    expect(toExportDate("2026-12-07T23:59:59+04:00")).toBe("2026-12-07");
    expect(toExportDate(null)).toBeNull();
    expect(toExportDate("garbage")).toBeNull();
  });
});
