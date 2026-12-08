"use client";

import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { getMe, type Me } from "@/lib/responders/client-api";
import { getExistingAccessToken, onSessionChange } from "@/lib/supabase/browser";

export type AccountState =
  | { readonly kind: "loading" }
  | { readonly kind: "signed_out" }
  | { readonly kind: "error"; readonly message: MessageKey }
  | { readonly kind: "ready"; readonly me: Me; readonly token: string };

const AccountContext = createContext<AccountState>({ kind: "loading" });
// Re-reads the account after a change the session does not signal (for example redeeming the invite code).
const ReloadAccountContext = createContext<() => void>(() => undefined);

async function loadAccount(): Promise<AccountState> {
  const token = await getExistingAccessToken();
  if (!token) {
    return { kind: "signed_out" };
  }
  try {
    return { kind: "ready", me: await getMe(token), token };
  } catch (error) {
    if (error instanceof ReportApiError && error.status === 401) {
      return { kind: "signed_out" };
    }
    return { kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" };
  }
}

/**
 * Holds who is using this browser for the whole app (one /api/me call per session change),
 * re-checked whenever the session changes in any tab. Never creates an account.
 */
export function AccountProvider({ children }: { readonly children: ReactNode }) {
  const [state, setState] = useState<AccountState>({ kind: "loading" });
  const latestRequest = useRef(0);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    const load = () => {
      // Only the newest load may update the state: an older, slower answer (for example
      // signed-in data arriving after a sign-out) is dropped.
      const requestId = ++latestRequest.current;
      loadAccount()
        .then((next) => {
          if (requestId === latestRequest.current) {
            setState(next);
          }
        })
        .catch((error: unknown) => console.warn("Account check failed", error));
    };
    load();
    const unsubscribe = onSessionChange(load);
    return () => {
      latestRequest.current += 1;
      unsubscribe();
    };
  }, [version]);

  return createElement(ReloadAccountContext.Provider, { value: reload }, createElement(AccountContext.Provider, { value: state }, children));
}

/** The current account state from AccountProvider. */
export function useAccount(): AccountState {
  return useContext(AccountContext);
}

/** Asks AccountProvider to load the account again (role changes the session cannot signal). */
export function useReloadAccount(): () => void {
  return useContext(ReloadAccountContext);
}
