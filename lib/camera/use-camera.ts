"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * Live rear camera via getUserMedia (US-1: no gallery picker).
 * Stops the stream when the component unmounts.
 */

export type CameraStatus = "starting" | "ready" | "denied" | "unavailable";

export function useCamera(): { readonly videoRef: RefObject<HTMLVideoElement | null>; readonly status: CameraStatus } {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<CameraStatus>("starting");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let isCancelled = false;

    async function start(): Promise<void> {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("unavailable");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (isCancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        setStatus("ready");
      } catch (error) {
        const name = error instanceof DOMException ? error.name : "";
        setStatus(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
      }
    }

    void start();
    return () => {
      isCancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return { videoRef, status };
}

/** Copies the current video frame onto a new full-resolution canvas. */
export function captureFrame(video: HTMLVideoElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext("2d");
  if (!context || canvas.width === 0 || canvas.height === 0) {
    throw new Error("Camera frame is not available yet");
  }
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}
