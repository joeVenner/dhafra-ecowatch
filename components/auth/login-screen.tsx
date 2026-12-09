"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Icon, type IconName } from "@/components/nav/icons";
import type { DemoLogin, DemoLoginRole } from "@/lib/auth/demo-logins";
import { homePathFor } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { getMe } from "@/lib/responders/client-api";
import { signInWithPassword, signOut } from "@/lib/supabase/browser";

const field =
  "field";

const DEMO_ROLE_COPY: Readonly<Record<DemoLoginRole, { readonly title: MessageKey; readonly hint: MessageKey; readonly icon: IconName }>> = {
  responder: { title: "roleResponder", hint: "demoLoginWorkerHint", icon: "broom" },
  supervisor: { title: "roleSupervisor", hint: "demoLoginSupervisorHint", icon: "inbox" },
  admin: { title: "roleAdmin", hint: "demoLoginAdminHint", icon: "key" },
};

/** One shared test login: who it is for, the email and password in full, and a one-tap sign-in. */
function DemoLoginCard({ login, isBusy, onUse }: { readonly login: DemoLogin; readonly isBusy: boolean; readonly onUse: (login: DemoLogin) => void }) {
  const { t } = useI18n();
  const copy = DEMO_ROLE_COPY[login.role];
  const headingId = useId();
  return (
    <li aria-labelledby={headingId} className="flex flex-col gap-3 rounded-2xl bg-paper p-4 ring-1 ring-line">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-sand">
          <Icon name={copy.icon} className="h-5 w-5" />
        </span>
        <div className="flex min-w-0 flex-col">
          <h3 id={headingId} className="font-bold">
            {t(copy.title)}
          </h3>
          <p className="text-sm text-muted">{t(copy.hint)}</p>
        </div>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-xl bg-sand-deep/50 px-3 py-2 text-sm">
        <dt className="text-muted">{t("emailLabel")}</dt>
        <dd dir="ltr" className="break-all text-start font-mono">
          {login.email}
        </dd>
        <dt className="text-muted">{t("passwordLabel")}</dt>
        <dd dir="ltr" className="break-all text-start font-mono">
          {login.password}
        </dd>
      </dl>
      <button type="button" aria-disabled={isBusy} onClick={() => onUse(login)} className="btn btn-secondary">
        {t("demoLoginUse", { role: t(copy.title) })}
      </button>
    </li>
  );
}

/** Email + password sign-in. Each person lands on their own panel; there is no redirect parameter to abuse. */
export function LoginScreen({ demoLogins = [] }: { readonly demoLogins?: readonly DemoLogin[] }) {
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

  const signIn = async (emailToUse: string, passwordToUse: string) => {
    if (isBusy || emailToUse.trim() === "" || passwordToUse === "") {
      return;
    }
    setIsBusy(true);
    setMessage(null);
    const result = await signInWithPassword(emailToUse.trim(), passwordToUse);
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

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void signIn(email, password);
  };

  // Fills the form too, so the person sees which login is being used.
  const handleUseDemo = (login: DemoLogin) => {
    setEmail(login.email);
    setPassword(login.password);
    void signIn(login.email, login.password);
  };

  return (
    // With test logins, the form and the logins sit side by side on wide screens.
    <div className={`mx-auto grid w-full max-w-lg gap-6 ${demoLogins.length > 0 ? "lg:max-w-5xl lg:grid-cols-2 lg:items-start" : ""}`}>
      <section className="card flex flex-col gap-4 p-5">
        <h1 className="text-3xl font-extrabold">{t("signInTitle")}</h1>
        <p>{t("signInIntro")}</p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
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
            className="btn btn-primary btn-lg"
          >
            {isBusy ? t("signingIn") : t("signInButton")}
          </button>
        </form>
      </section>

      {demoLogins.length > 0 && (
        <section aria-labelledby="demo-logins-heading" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="demo-logins-heading" className="text-xl font-bold">
              {t("demoLoginsTitle")}
            </h2>
            <p className="text-sm text-muted">{t("demoLoginsIntro")}</p>
          </div>
          <ul className="flex flex-col gap-3">
            {demoLogins.map((login) => (
              <DemoLoginCard key={login.role} login={login} isBusy={isBusy} onUse={handleUseDemo} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
