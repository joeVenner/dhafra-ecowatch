"use client";

import { useId, useState, type FormEvent } from "react";
import { ROLE_LABEL_KEYS } from "@/components/auth/role-label";
import { createAccountSchema, generateTemporaryPassword, MIN_PASSWORD_LENGTH } from "@/lib/admin/accounts";
import { createAccount } from "@/lib/admin/client-api";
import { STAFF_ROLES, type Role } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";

export const fieldClass =
  "min-h-12 rounded-xl border-2 border-ink bg-white px-3 text-base focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";
export const primaryButton =
  "min-h-12 rounded-xl bg-ink px-5 font-bold text-sand focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus aria-disabled:opacity-40";
export const secondaryButton =
  "min-h-12 rounded-xl border-2 border-ink px-4 font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus aria-disabled:opacity-40";

type Feedback = { readonly kind: "ok"; readonly email: string } | { readonly kind: "error"; readonly message: MessageKey } | null;

/** Creates a staff account with a temporary password the admin hands over in person. */
export function CreateStaffForm({ token, onCreated }: { readonly token: string; readonly onCreated: () => void }) {
  const { t } = useI18n();
  const ids = { email: useId(), password: useId(), role: useId(), nickname: useId() };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("responder");
  const [nickname, setNickname] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const input = { email, password, role, ...(nickname.trim() ? { nickname: nickname.trim() } : {}) };
  const isValid = createAccountSchema.safeParse(input).success;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusy || !isValid) {
      return;
    }
    setIsBusy(true);
    setFeedback(null);
    try {
      await createAccount(token, createAccountSchema.parse(input));
      setFeedback({ kind: "ok", email: email.trim().toLowerCase() });
      setEmail("");
      setNickname("");
      onCreated();
    } catch (error) {
      setFeedback({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section aria-labelledby="create-staff-heading" className="card flex flex-col gap-4 p-4">
      <h2 id="create-staff-heading" className="text-xl font-bold">
        {t("createStaffTitle")}
      </h2>
      <p className="text-sm">{t("createStaffHint")}</p>
      <form onSubmit={(event) => void handleSubmit(event)} className="grid gap-4 sm:grid-cols-2" noValidate>
        <label htmlFor={ids.email} className="flex flex-col gap-1 font-semibold">
          {t("emailLabel")}
          <input id={ids.email} type="email" dir="ltr" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} className={fieldClass} />
        </label>
        <label htmlFor={ids.nickname} className="flex flex-col gap-1 font-semibold">
          {t("nicknameLabel")}
          <input id={ids.nickname} type="text" maxLength={40} value={nickname} onChange={(event) => setNickname(event.target.value)} className={fieldClass} />
        </label>
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.password} className="font-semibold">
            {t("tempPasswordLabel")}
          </label>
          <div className="flex gap-2">
            <input
              id={ids.password}
              // Visible on purpose: the admin reads it out or writes it down for the new staff member.
              type="text"
              dir="ltr"
              autoComplete="new-password"
              spellCheck={false}
              minLength={MIN_PASSWORD_LENGTH}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`${fieldClass} min-w-0 flex-1 font-mono`}
            />
            <button type="button" onClick={() => setPassword(generateTemporaryPassword((array) => crypto.getRandomValues(array)))} className={secondaryButton}>
              {t("generatePassword")}
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.role} className="font-semibold">
            {t("roleLabel")}
          </label>
          <select id={ids.role} value={role} onChange={(event) => setRole(event.target.value as Role)} className={fieldClass}>
            {STAFF_ROLES.map((option) => (
              <option key={option} value={option}>
                {t(ROLE_LABEL_KEYS[option])}
              </option>
            ))}
          </select>
        </div>
        <p role="status" className="font-semibold empty:hidden sm:col-span-2">
          {feedback?.kind === "ok" ? t("accountCreated", { email: feedback.email }) : null}
        </p>
        <p role="alert" className="font-semibold text-danger empty:hidden sm:col-span-2">
          {feedback?.kind === "error" ? t(feedback.message) : null}
        </p>
        <button type="submit" aria-disabled={isBusy || !isValid} className={`${primaryButton} sm:col-span-2`}>
          {t("createAccountButton")}
        </button>
      </form>
    </section>
  );
}
