"use client";

import { useRef, useState } from "react";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";

export type ActionFeedback = { readonly kind: "ok" } | { readonly kind: "error"; readonly message: MessageKey } | null;

/** Runs one server action at a time for a row and keeps its feedback. A ref blocks same-tick double taps. */
export function useRowAction(onDone: () => void) {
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
      setFeedback({ kind: "ok" });
      onDone();
    } catch (error) {
      setFeedback({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
    } finally {
      isRunning.current = false;
      setIsBusy(false);
    }
  };
  return { isBusy, feedback, run };
}
