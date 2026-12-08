"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LanguageToggle } from "@/components/language-toggle";
import { useReloadAccount } from "@/lib/auth/use-account";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { getMe, isResponderRole, type Role } from "@/lib/responders/client-api";
import { getAccessToken } from "@/lib/supabase/browser";
import { ResponderSignIn } from "./responder-sign-in";
import { Worklist } from "./worklist";
import { BrandMark } from "@/components/brand/brand-mark";

type State = { readonly kind: "loading" } | { readonly kind: "error"; readonly message: MessageKey } | { readonly kind: "ready"; readonly role: Role };

export function ResponderScreen() {
  const reloadAccount = useReloadAccount();
  const { t } = useI18n();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let isCancelled = false;
    getAccessToken()
      .then(getMe)
      .then((me) => !isCancelled && setState({ kind: "ready", role: me.role }))
      .catch((error: unknown) => {
        if (!isCancelled) {
          setState({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
        }
      });
    return () => {
      isCancelled = true;
    };
  }, []);

  return (
    <main className="screen-in mx-auto flex min-h-dvh max-w-2xl flex-col gap-6 p-4">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" className="flex min-h-12 items-center gap-2 text-lg font-bold underline-offset-4 hover:underline">
          <BrandMark className="h-8 w-8" />
          {t("appName")}
        </Link>
        <LanguageToggle />
      </header>
      {state.kind === "loading" && <p role="status">{t("loading")}</p>}
      {state.kind === "error" && (
        <p role="alert" className="text-lg font-semibold">
          {t(state.message)}
        </p>
      )}
      {state.kind === "ready" && !isResponderRole(state.role) && <ResponderSignIn
          onSignedIn={(role) => {
            setState({ kind: "ready", role });
            // The role changed without a session change: the console and header must see it.
            reloadAccount();
          }}
        />}
      {state.kind === "ready" && isResponderRole(state.role) && (
        <>
          {/* The panel adds "my work" numbers; this page keeps working for the invite-code path. */}
          <Link href="/console/work" className="min-h-12 w-fit rounded-xl border-2 border-ink px-4 py-2.5 font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus">
            {t("openWorkPanel")}
          </Link>
          <Worklist />
        </>
      )}
    </main>
  );
}
