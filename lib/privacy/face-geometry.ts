/**
 * Pure geometry for on-device face blurring (spec 8.1). Kept separate from the
 * browser code so it is unit tested.
 */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Spec 8.1: blur each detected face box expanded by 20%. */
export const FACE_BOX_EXPANSION = 0.2;

/**
 * Grows a box by `ratio` of its size on every side's share (20% wider and taller in
 * total, centred), then clamps it to the image. Returns null if nothing is left.
 */
export function expandAndClamp(box: Rect, ratio: number, imageWidth: number, imageHeight: number): Rect | null {
  const growX = (box.width * ratio) / 2;
  const growY = (box.height * ratio) / 2;
  const left = Math.max(0, Math.floor(box.x - growX));
  const top = Math.max(0, Math.floor(box.y - growY));
  const right = Math.min(imageWidth, Math.ceil(box.x + box.width + growX));
  const bottom = Math.min(imageHeight, Math.ceil(box.y + box.height + growY));
  if (right <= left || bottom <= top) {
    return null;
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Regions to run the face detector on: the whole frame, then a 2x2 grid of
 * overlapping tiles. The detector works on a small input, so faces far from the
 * camera are only found when a tile enlarges them.
 */
export function detectionRegions(imageWidth: number, imageHeight: number, overlap = 0.15): readonly Rect[] {
  const regions: Rect[] = [{ x: 0, y: 0, width: imageWidth, height: imageHeight }];
  const tileWidth = Math.ceil((imageWidth / 2) * (1 + overlap));
  const tileHeight = Math.ceil((imageHeight / 2) * (1 + overlap));
  for (const column of [0, 1]) {
    for (const row of [0, 1]) {
      const x = column === 0 ? 0 : imageWidth - tileWidth;
      const y = row === 0 ? 0 : imageHeight - tileHeight;
      regions.push({ x, y, width: tileWidth, height: tileHeight });
    }
  }
  return regions;
}

/** Translates a box found inside a region back to full-image coordinates. */
export function toImageCoordinates(box: Rect, region: Rect): Rect {
  return { x: box.x + region.x, y: box.y + region.y, width: box.width, height: box.height };
}

/** Pixelation cell size: about 8 cells across the face, so features are unrecognisable. */
export function pixelCellSize(box: Rect): number {
  return Math.max(4, Math.ceil(Math.max(box.width, box.height) / 8));
}

/** Target size that fits within maxSide, keeping the aspect ratio and never upscaling. */
export function fitWithin(width: number, height: number, maxSide: number): { readonly width: number; readonly height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
