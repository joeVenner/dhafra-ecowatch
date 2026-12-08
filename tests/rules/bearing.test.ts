import { describe, expect, it } from "vitest";
import { bearingDegrees, compassPoint } from "@/lib/rules/geo";

const MADINAT_ZAYED = { lat: 23.6833, lng: 53.7036 };

describe("bearing and compass point", () => {
  it("points north, east, south and west along the axes", () => {
    expect(bearingDegrees(MADINAT_ZAYED, { lat: 23.8, lng: 53.7036 })).toBeCloseTo(0, 1);
    expect(bearingDegrees(MADINAT_ZAYED, { lat: 23.6833, lng: 53.9 })).toBeCloseTo(90, 0);
    expect(bearingDegrees(MADINAT_ZAYED, { lat: 23.5, lng: 53.7036 })).toBeCloseTo(180, 1);
    expect(bearingDegrees(MADINAT_ZAYED, { lat: 23.6833, lng: 53.5 })).toBeCloseTo(270, 0);
  });

  it("names the nearest of eight points, wrapping at north", () => {
    expect(compassPoint(0)).toBe("n");
    expect(compassPoint(22)).toBe("n");
    expect(compassPoint(23)).toBe("ne");
    expect(compassPoint(135)).toBe("se");
    expect(compassPoint(338)).toBe("n");
    expect(compassPoint(-90)).toBe("w");
    expect(compassPoint(720 + 225)).toBe("sw");
  });
});
