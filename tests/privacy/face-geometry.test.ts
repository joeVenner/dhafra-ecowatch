import { describe, expect, it } from "vitest";
import { detectionRegions, expandAndClamp, fitWithin, pixelCellSize, toImageCoordinates } from "@/lib/privacy/face-geometry";

describe("expandAndClamp", () => {
  it("grows a box by 20% around its centre", () => {
    expect(expandAndClamp({ x: 100, y: 100, width: 50, height: 100 }, 0.2, 1000, 1000)).toEqual({ x: 95, y: 90, width: 60, height: 120 });
  });

  it("clamps to the image edges", () => {
    expect(expandAndClamp({ x: 0, y: 0, width: 50, height: 50 }, 0.2, 52, 1000)).toEqual({ x: 0, y: 0, width: 52, height: 55 });
  });

  it("returns null for a box fully outside the image", () => {
    expect(expandAndClamp({ x: 2000, y: 0, width: 10, height: 10 }, 0.2, 1000, 1000)).toBeNull();
  });
});

describe("detectionRegions", () => {
  const regions = detectionRegions(1920, 1080);

  it("covers the full frame plus four tiles", () => {
    expect(regions).toHaveLength(5);
    expect(regions[0]).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
  });

  it("keeps every tile inside the image and overlapping the centre", () => {
    for (const tile of regions.slice(1)) {
      expect(tile.x).toBeGreaterThanOrEqual(0);
      expect(tile.y).toBeGreaterThanOrEqual(0);
      expect(tile.x + tile.width).toBeLessThanOrEqual(1920);
      expect(tile.y + tile.height).toBeLessThanOrEqual(1080);
      expect(tile.x).toBeLessThan(960);
      expect(tile.x + tile.width).toBeGreaterThan(960);
    }
  });
});

describe("helpers", () => {
  it("translates tile boxes back to image coordinates", () => {
    expect(toImageCoordinates({ x: 10, y: 20, width: 5, height: 6 }, { x: 800, y: 400, width: 1, height: 1 })).toEqual({ x: 810, y: 420, width: 5, height: 6 });
  });

  it("uses about 8 pixel cells across a face, at least 4 px", () => {
    expect(pixelCellSize({ x: 0, y: 0, width: 160, height: 80 })).toBe(20);
    expect(pixelCellSize({ x: 0, y: 0, width: 10, height: 10 })).toBe(4);
  });

  it("fits images within 1024 px without upscaling", () => {
    expect(fitWithin(4032, 3024, 1024)).toEqual({ width: 1024, height: 768 });
    expect(fitWithin(1080, 1920, 1024)).toEqual({ width: 576, height: 1024 });
    expect(fitWithin(640, 480, 1024)).toEqual({ width: 640, height: 480 });
  });
});
