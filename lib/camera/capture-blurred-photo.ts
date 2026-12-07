"use client";

import { captureFrame } from "@/lib/camera/use-camera";
import { fitWithin } from "@/lib/privacy/face-geometry";
import { blurFacesInPlace } from "@/lib/privacy/face-blur";

/** Shared by the report and clean-up flows so both follow the same privacy pipeline. */

const MAX_PHOTO_SIDE = 1024;
const JPEG_QUALITY = 0.8;

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  const size = fitWithin(canvas.width, canvas.height, MAX_PHOTO_SIDE);
  const output = document.createElement("canvas");
  output.width = size.width;
  output.height = size.height;
  const context = output.getContext("2d");
  if (!context) {
    return Promise.reject(new Error("Canvas 2D context unavailable"));
  }
  context.drawImage(canvas, 0, 0, size.width, size.height);
  return new Promise((resolve, reject) =>
    output.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("JPEG encoding failed"))), "image/jpeg", JPEG_QUALITY),
  );
}

/**
 * Grabs the current frame, blurs faces at full resolution, then downsizes to a JPEG.
 * Throws PrivacyError if blurring fails, so nothing unblurred can be uploaded.
 * `onBlurring` lets the UI show progress once the frame is safely captured.
 */
export async function captureBlurredPhoto(video: HTMLVideoElement, onBlurring?: () => void): Promise<Blob> {
  const frame = captureFrame(video);
  onBlurring?.();
  try {
    await blurFacesInPlace(frame);
    return await toJpeg(frame);
  } finally {
    frame.width = 0;
    frame.height = 0;
  }
}
