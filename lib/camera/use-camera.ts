"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * Live rear camera via getUserMedia (US-1: no gallery picker).
 * The stream runs only while `isActive`; it is stopped between captures and
 * restarted afterwards, because iOS Safari can freeze or blank a hidden video.
 * It also restarts when iOS kills the stream (backgrounding, phone call).
 */

export type CameraStatus = "starting" | "ready" | "denied" | "unavailable";

export function useCamera(isActive: boolean): { readonly videoRef: RefObject<HTMLVideoElement | null>; readonly status: CameraStatus } {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<CameraStatus>("starting");
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    if (!isActive) {
      return;
    }
    let stream: MediaStream | null = null;
    let isCancelled = false;
    const video = videoRef.current;

    const restartIfEnded = () => {
      const isEnded = stream?.getVideoTracks().some((track) => track.readyState === "ended") ?? false;
      if (document.visibilityState === "visible" && isEnded) {
        setGeneration((value) => value + 1);
      }
    };

    async function start(): Promise<void> {
      setStatus("starting");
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
        stream.getVideoTracks().forEach((track) => track.addEventListener("ended", restartIfEnded));
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        setStatus("ready");
      } catch (error) {
        if (isCancelled) {
          return;
        }
        const name = error instanceof DOMException ? error.name : "";
        setStatus(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
      }
    }

    document.addEventListener("visibilitychange", restartIfEnded);
    void start();
    return () => {
      isCancelled = true;
      // Next activation starts from "starting", so capture is never enabled on a dead stream.
      setStatus("starting");
      document.removeEventListener("visibilitychange", restartIfEnded);
      stream?.getTracks().forEach((track) => track.stop());
      if (video) {
        video.srcObject = null;
      }
    };
  }, [isActive, generation]);

  return { videoRef, status };
}

/** Copies the current video frame onto a new full-resolution canvas. */
export function captureFrame(video: HTMLVideoElement): HTMLCanvasElement {
  if (video.videoWidth === 0 || video.videoHeight === 0 || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    throw new Error("Camera frame is not available yet");
  }
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context unavailable");
  }
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}
