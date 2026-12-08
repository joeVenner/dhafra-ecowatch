"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { saveAccountSchema, type SaveAccountFailure } from "@/lib/me/account";
import { saveAnonymousAccount } from "@/lib/supabase/browser";
import { fieldClass, primaryButton } from "../styles";

const FAILURE_KEYS: Readonly<Record<SaveAccountFailure, MessageKey>> = {
  email_taken: "errorEmailTaken",
  weak_password: "errorWeakPassword",
  rate_limited: "errorRateLimited",
  already_named: "errorAlreadyNamed",
  network: "errorGeneric",
  failed: "errorGeneric",
};

type Outcome = { readonly kind: "saved" } | { readonly kind: "confirm_email" } | { readonly kind: "error"; readonly message: MessageKey } | null;

/** Turns the anonymous session on this phone into an email + password account, in place. */
export function SaveAccountForm() {
  const { t } = useI18n();
  const ids = { email: useId(), password: useId(), hint: useId() };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const isSubmitting = useRef(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const parsed = saveAccountSchema.safeParse({ email, password });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting.current || !parsed.success) {
      return;
    }
    isSubmitting.current = true;
    setIsBusy(true);
    setOutcome(null);
    try {
      const result = await saveAnonymousAccount(parsed.data);
      if (result.ok) {
        // On success the account state reloads (session change) and this form is replaced.
        setOutcome({ kind: result.needsConfirmation ? "confirm_email" : "saved" });
        setPassword("");
        return;
      }
      setOutcome({ kind: "error", message: FAILURE_KEYS[result.reason] });
      queueMicrotask(() => alertRef.current?.focus());
    } finally {
      isSubmitting.current = false;
      setIsBusy(false);
    }
  };

  return (
    <section aria-labelledby="save-account-heading" className="card flex flex-col gap-4 p-4">
      <h2 id="save-account-heading" className="text-xl font-bold">
        {t("saveAccountTitle")}
      </h2>
      <p>{t("saveAccountBody")}</p>
      <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4" noValidate>
        <label htmlFor={ids.email} className="flex flex-col gap-1 font-semibold">
          {t("emailLabel")}
          <input id={ids.email} type="email" dir="ltr" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={fieldClass} />
        </label>
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.password} className="font-semibold">
            {t("passwordLabel")}
          </label>
          <input
            id={ids.password}
            type="password"
            dir="ltr"
            autoComplete="new-password"
            aria-describedby={ids.hint}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={fieldClass}
          />
          <p id={ids.hint} className="text-sm">
            {t("passwordHintReporter")}
          </p>
        </div>
        <p role="status" className="min-h-5 font-semibold">
          {outcome?.kind === "saved" ? t("accountSavedMessage") : outcome?.kind === "confirm_email" ? t("accountNeedsConfirmation") : null}
        </p>
        <p ref={alertRef} tabIndex={-1} role="alert" className="min-h-5 font-semibold text-danger outline-none">
          {outcome?.kind === "error" ? t(outcome.message) : null}
        </p>
        <button type="submit" aria-disabled={isBusy || !parsed.success} className={primaryButton}>
          {t("saveAccountButton")}
        </button>
      </form>
    </section>
  );
}
