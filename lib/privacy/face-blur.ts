"use client";

import type { FaceDetector } from "@mediapipe/tasks-vision";
import { detectionRegions, expandAndClamp, FACE_BOX_EXPANSION, pixelCellSize, toImageCoordinates, type Rect } from "./face-geometry";

/**
 * On-device face blurring (spec 8.1). Fails closed: if the detector cannot load,
 * throws, or takes longer than the timeout, the caller must not upload anything.
 */

const WASM_BASE_PATH = "/mediapipe/wasm";
// The model is fetched by the browser from Google's model store; no image data leaves the phone.
const FACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";
// Low threshold on purpose: blurring a non-face costs nothing, missing a face does.
const MIN_DETECTION_CONFIDENCE = 0.3;
export const PRIVACY_TIMEOUT_MS = 10_000;

export class PrivacyError extends Error {
  constructor(message: string, options?: { readonly cause?: unknown }) {
    super(message, options);
    this.name = "PrivacyError";
  }
}

let detectorPromise: Promise<FaceDetector> | null = null;

async function createDetector(): Promise<FaceDetector> {
  const { FaceDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE_PATH);
  return FaceDetector.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: "CPU" },
    runningMode: "IMAGE",
    minDetectionConfidence: MIN_DETECTION_CONFIDENCE,
  });
}

/** Starts loading the detector early (e.g. on the home screen) so capture feels instant. */
export function preloadFaceDetector(): Promise<FaceDetector> {
  if (!detectorPromise) {
    detectorPromise = createDetector().catch((error: unknown) => {
      detectorPromise = null; // allow a retry on the next attempt
      throw error;
    });
  }
  return detectorPromise;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new PrivacyError(`Face blurring timed out after ${ms} ms`)), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function findFaces(detector: FaceDetector, source: HTMLCanvasElement): Rect[] {
  const faces: Rect[] = [];
  for (const region of detectionRegions(source.width, source.height)) {
    const tile = document.createElement("canvas");
    tile.width = region.width;
    tile.height = region.height;
    const tileContext = tile.getContext("2d");
    if (!tileContext) {
      throw new PrivacyError("Canvas 2D context unavailable");
    }
    tileContext.drawImage(source, region.x, region.y, region.width, region.height, 0, 0, region.width, region.height);
    for (const detection of detector.detect(tile).detections) {
      const box = detection.boundingBox;
      if (box) {
        faces.push(toImageCoordinates({ x: box.originX, y: box.originY, width: box.width, height: box.height }, region));
      }
    }
    // Free the tile's backing store at once; iOS limits total canvas memory.
    tile.width = 0;
    tile.height = 0;
  }
  return faces;
}

function pixelate(context: CanvasRenderingContext2D, box: Rect): void {
  const cell = pixelCellSize(box);
  const smallWidth = Math.max(1, Math.ceil(box.width / cell));
  const smallHeight = Math.max(1, Math.ceil(box.height / cell));
  const small = document.createElement("canvas");
  small.width = smallWidth;
  small.height = smallHeight;
  const smallContext = small.getContext("2d");
  if (!smallContext) {
    throw new PrivacyError("Canvas 2D context unavailable");
  }
  smallContext.drawImage(context.canvas, box.x, box.y, box.width, box.height, 0, 0, smallWidth, smallHeight);
  context.save();
  context.imageSmoothingEnabled = false;
  context.drawImage(small, 0, 0, smallWidth, smallHeight, box.x, box.y, box.width, box.height);
  context.restore();
  small.width = 0;
  small.height = 0;
}

/**
 * Finds and pixelates every face in the canvas, in place.
 * @returns the number of face regions blurred.
 * @throws PrivacyError on any failure or timeout; the photo must then not be uploaded.
 */
export async function blurFacesInPlace(canvas: HTMLCanvasElement, timeoutMs = PRIVACY_TIMEOUT_MS): Promise<number> {
  const run = async (): Promise<number> => {
    const detector = await preloadFaceDetector();
    const context = canvas.getContext("2d");
    if (!context) {
      throw new PrivacyError("Canvas 2D context unavailable");
    }
    const faces = findFaces(detector, canvas);
    let blurred = 0;
    for (const face of faces) {
      const area = expandAndClamp(face, FACE_BOX_EXPANSION, canvas.width, canvas.height);
      if (area) {
        pixelate(context, area);
        blurred++;
      }
    }
    return blurred;
  };
  try {
    return await withTimeout(run(), timeoutMs);
  } catch (error) {
    throw error instanceof PrivacyError ? error : new PrivacyError("Face blurring failed", { cause: error });
  }
}
