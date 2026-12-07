"use client";

import { useEffect, useRef } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";

/**
 * Full-screen safety message for hazardous waste (US-9). Never asks anyone to handle it.
 * Modal: focus moves in, stays on the single button, Escape closes, focus returns after.
 */
export function HazardAlert({ onClose }: { readonly onClose: () => void }) {
  const { t } = useI18n();
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    buttonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      } else if (event.key === "Tab") {
        event.preventDefault();
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [onClose]);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="hazard-title"
      aria-describedby="hazard-body"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-danger p-8 text-center text-white"
    >
      <div aria-hidden="true" className="text-8xl">
        ⚠
      </div>
      <h2 id="hazard-title" className="text-4xl font-extrabold">
        {t("hazardTitle")}
      </h2>
      <p id="hazard-body" className="max-w-md text-xl font-semibold">
        {t("hazardBody")}
      </p>
      <button
        ref={buttonRef}
        type="button"
        onClick={onClose}
        className="min-h-14 rounded-full bg-white px-10 text-lg font-bold text-danger focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white"
      >
        {t("understood")}
      </button>
    </div>
  );
}
