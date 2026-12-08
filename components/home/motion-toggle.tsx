"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/nav/icons";
import { useI18n } from "@/lib/i18n/i18n-provider";

const MOTION_STORAGE_KEY = "dhafra.motion";

function readIsPaused(): boolean {
  try {
    return window.localStorage.getItem(MOTION_STORAGE_KEY) === "paused";
  } catch (error) {
    // Storage blocked (private mode): the animation runs and the button still works for this visit.
    console.warn("[home] could not read the motion preference", error);
    return false;
  }
}

function applyIsPaused(isPaused: boolean): void {
  if (isPaused) {
    document.documentElement.dataset.motion = "paused";
  } else {
    delete document.documentElement.dataset.motion;
  }
}

/**
 * Pauses the landing page's looping art (the drifting hero and the caravan), as WCAG 2.2.2
 * asks for motion that runs longer than five seconds. Remembered on this browser. Hidden when
 * the system already asks for reduced motion, because then nothing moves.
 */
export function MotionToggle({ className = "" }: { readonly className?: string }) {
  const { t } = useI18n();
  // Decided after mount: the server cannot know this browser's choice.
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const stored = readIsPaused();
    applyIsPaused(stored);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage once after mount
    setIsPaused(stored);
  }, []);

  const toggle = () => {
    const next = !isPaused;
    setIsPaused(next);
    applyIsPaused(next);
    try {
      window.localStorage.setItem(MOTION_STORAGE_KEY, next ? "paused" : "running");
    } catch (error) {
      console.warn("[home] could not save the motion preference", error);
    }
  };

  return (
    <button type="button" aria-pressed={isPaused} onClick={toggle} className={`btn btn-quiet btn-sm bg-paper/85 motion-reduce:hidden ${className}`}>
      <Icon name={isPaused ? "play" : "pause"} className="h-4 w-4" />
      {t("pauseAnimation")}
    </button>
  );
}
