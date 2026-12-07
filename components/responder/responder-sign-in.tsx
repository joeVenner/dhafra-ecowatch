"use client";

import { useRef, useState, type FormEvent } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { redeemInvite, type Role } from "@/lib/responders/client-api";
import { getAccessToken } from "@/lib/supabase/browser";

const field =
  "min-h-12 w-full rounded-xl border-2 border-ink bg-white px-4 text-lg focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** Invite-code form; the server decides whether the role changes. */
export function ResponderSignIn({ onSignedIn }: { readonly onSignedIn: (role: Role) => void }) {
  const { t } = useI18n();
  const [code, setCode] = useState("");
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState<MessageKey | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const isBusyRef = useRef(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isBusyRef.current || code.trim() === "") {
      return;
    }
    isBusyRef.current = true;
    setIsBusy(true);
    setError(null);
    try {
      const token = await getAccessToken();
      onSignedIn(await redeemInvite(token, code, nickname));
    } catch (caught) {
      setError(caught instanceof ReportApiError ? caught.messageKey : "errorGeneric");
    } finally {
      isBusyRef.current = false;
      setIsBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5" noValidate>
      <h1 className="text-3xl font-extrabold">{t("responderTitle")}</h1>
      <p className="text-lg">{t("responderIntro")}</p>
      <label className="flex flex-col gap-2 text-lg font-semibold">
        {t("inviteCode")}
        <input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={100}
          aria-invalid={error === "errorWrongCode"}
          aria-describedby={error ? "sign-in-error" : undefined}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-2 text-lg font-semibold">
        {t("nicknameOptional")}
        <input value={nickname} onChange={(event) => setNickname(event.target.value)} autoComplete="nickname" maxLength={40} className={field} />
      </label>
      {error && (
        <p id="sign-in-error" role="alert" className="rounded-lg border-2 border-danger p-3 font-semibold text-danger">
          {t(error)}
        </p>
      )}
      <button
        type="submit"
        disabled={isBusy || code.trim() === ""}
        aria-busy={isBusy}
        className="min-h-14 w-full rounded-2xl bg-ink px-6 text-xl font-bold text-sand disabled:opacity-40 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        {t("signIn")}
      </button>
    </form>
  );
}
