"use client";

import { useEffect, useState } from "react";
import type { AiTrust } from "@/lib/ai-trust/aggregate";
import { getAiTrust } from "@/lib/ai-trust/client-api";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";

export type AiTrustState =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: MessageKey }
  | { readonly kind: "ready"; readonly trust: AiTrust };

/** Loads the public AI trust totals once per mount (shared by the AI page and the landing section). */
export function useAiTrust(): AiTrustState {
  const [state, setState] = useState<AiTrustState>({ kind: "loading" });
  useEffect(() => {
    let isCancelled = false;
    getAiTrust()
      .then((trust) => !isCancelled && setState({ kind: "ready", trust }))
      .catch((error: unknown) => {
        if (!isCancelled) {
          console.error("[ai-trust] loading the totals failed", error);
          setState({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
        }
      });
    return () => {
      isCancelled = true;
    };
  }, []);
  return state;
}
