"use client";

import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";

export type ActionFeedback = { readonly kind: "error"; readonly message: MessageKey } | null;

/**
 * Runs one server action at a time for a row. A ref blocks same-tick double taps.
 * Success is reported to the panel (`onDone(message)`), whose live region survives the row
 * disappearing. A conflict also refreshes, because the row on screen is out of date.
 */
export function useRowAction(onDone: (message: MessageKey | null) => void, successMessage: MessageKey) {
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<ActionFeedback>(null);
  const isRunning = useRef(false);

  const run = async (action: () => Promise<void>): Promise<void> => {
    if (isRunning.current) {
      return;
    }
    isRunning.current = true;
    setIsBusy(true);
    setFeedback(null);
    try {
      await action();
      onDone(successMessage);
    } catch (error) {
      const message = error instanceof ReportApiError ? error.messageKey : "errorGeneric";
      setFeedback({ kind: "error", message });
      if (error instanceof ReportApiError && error.status === 409) {
        onDone(null);
      }
    } finally {
      isRunning.current = false;
      setIsBusy(false);
    }
  };
  return { isBusy, feedback, run };
}

const DISARM_AFTER_MS = 5000;

/** Two-tap confirm state that disarms itself after a few seconds (blur is unreliable on Safari). */
export function useArmed<T>(): readonly [T | null, (value: T | null) => void] {
  const [armed, setArmed] = useState<T | null>(null);
  useEffect(() => {
    if (armed === null) {
      return;
    }
    const timer = window.setTimeout(() => setArmed(null), DISARM_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return [armed, setArmed] as const;
}
