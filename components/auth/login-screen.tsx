"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AppHeader } from "@/components/auth/app-header";
import { homePathFor } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { getMe } from "@/lib/responders/client-api";
import { signInWithPassword, signOut } from "@/lib/supabase/browser";

const field =
  "min-h-12 rounded-xl border-2 border-ink bg-white px-3 text-base focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** Email + password sign-in. Each person lands on their own panel; there is no redirect parameter to abuse. */
export function LoginScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const emailId = useId();
  const passwordId = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<MessageKey | null>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);

  // After a failed attempt, move focus to the error so keyboard and screen-reader users hear it in place.
  useEffect(() => {
    if (message) {
      messageRef.current?.focus();
    }
  }, [message]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy || email.trim() === "" || password === "") {
      return;
    }
    setIsBusy(true);
    setMessage(null);
    const result = await signInWithPassword(email.trim(), password);
    if (!result.ok) {
      setMessage(result.reason === "network" ? "errorNetwork" : result.reason === "rate_limited" ? "errorRateLimited" : "signInFailed");
      setIsBusy(false);
      return;
    }
    try {
      const me = await getMe(result.token);
      router.replace(homePathFor(me.role));
    } catch (error) {
      // A disabled account can sign in to Supabase but our API refuses it: do not leave it signed in.
      // Other failures (network, server) keep the session so a retry works.
      if (error instanceof ReportApiError && error.status === 403) {
        await signOut().catch((signOutError: unknown) => console.warn("Sign-out after refusal failed", signOutError));
      }
      setMessage(error instanceof ReportApiError ? error.messageKey : "errorGeneric");
      setIsBusy(false);
    }
  };

  return (
    <main className="screen-in mx-auto flex min-h-dvh max-w-lg flex-col gap-6 p-4">
      <AppHeader />
      <section className="card flex flex-col gap-4 p-5">
        <h1 className="text-3xl font-extrabold">{t("signInTitle")}</h1>
        <p>{t("signInIntro")}</p>
        <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4" noValidate>
          <label htmlFor={emailId} className="flex flex-col gap-1 font-semibold">
            {t("emailLabel")}
            <input
              id={emailId}
              type="email"
              inputMode="email"
              autoComplete="username"
              dir="ltr"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={field}
            />
          </label>
          <label htmlFor={passwordId} className="flex flex-col gap-1 font-semibold">
            {t("passwordLabel")}
            <input
              id={passwordId}
              type="password"
              autoComplete="current-password"
              dir="ltr"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={field}
            />
          </label>
          <p ref={messageRef} tabIndex={-1} role="alert" className="font-semibold text-danger empty:hidden">
            {message ? t(message) : null}
          </p>
          <button
            type="submit"
            // aria-disabled, not disabled: a disabled button drops keyboard focus to the page body.
            aria-disabled={isBusy || email.trim() === "" || password === ""}
            className="min-h-14 rounded-2xl bg-ink px-6 text-xl font-bold text-sand focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus aria-disabled:opacity-40"
          >
            {isBusy ? t("signingIn") : t("signInButton")}
          </button>
        </form>
      </section>
    </main>
  );
}
