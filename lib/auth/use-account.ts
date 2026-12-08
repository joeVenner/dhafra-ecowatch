"use client";

import { useEffect, useState } from "react";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { getMe, type Me } from "@/lib/responders/client-api";
import { getExistingAccessToken, onSessionChange } from "@/lib/supabase/browser";

export type AccountState =
  | { readonly kind: "loading" }
  | { readonly kind: "signed_out" }
  | { readonly kind: "error"; readonly message: MessageKey }
  | { readonly kind: "ready"; readonly me: Me; readonly token: string };

/**
 * Who is using this browser, re-checked whenever the session changes in any tab.
 * Never creates an account: a visitor without a session is simply "signed_out".
 */
export function useAccount(): AccountState {
  const [state, setState] = useState<AccountState>({ kind: "loading" });

  useEffect(() => {
    let isCancelled = false;
    const load = () => {
      getExistingAccessToken()
        .then(async (token) => {
          if (!token) {
            return { kind: "signed_out" } as const;
          }
          return { kind: "ready", me: await getMe(token), token } as const;
        })
        .then((next) => !isCancelled && setState(next))
        .catch((error: unknown) => {
          if (isCancelled) {
            return;
          }
          if (error instanceof ReportApiError && error.status === 401) {
            setState({ kind: "signed_out" });
            return;
          }
          setState({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
        });
    };
    load();
    const unsubscribe = onSessionChange(load);
    return () => {
      isCancelled = true;
      unsubscribe();
    };
  }, []);

  return state;
}
