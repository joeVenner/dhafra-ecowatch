"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ROLE_LABEL_KEYS } from "@/components/auth/role-label";
import { MyActivity } from "@/components/home/my-activity";
import { homePathFor } from "@/lib/auth/roles";
import { useAccount } from "@/lib/auth/use-account";
import { isolateLtr } from "@/lib/i18n/bidi";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { signOut } from "@/lib/supabase/browser";
import { SaveAccountForm } from "./me/save-account-form";
import { secondaryButton } from "./styles";

/**
 * "My account". Anonymous (or no session): save the reports on this phone into an account,
 * or sign in to one. Named account: who you are and your reports and points (sign-out is here: the site header has none).
 * Not role-gated: every person may have this page.
 */
export function MePanel() {
  const { t } = useI18n();
  const account = useAccount();
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  // Lives above the form, which unmounts as soon as the account reloads as a named one.
  const [isJustSaved, setIsJustSaved] = useState(false);
  const isNamed = account.kind === "ready" && !account.me.isAnonymous;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-extrabold">{t("panelMeTitle")}</h1>
      {/* Always in the page, so the save is announced when the text appears. */}
      <p role="status" className="min-h-6 font-semibold empty:min-h-0">
        {isJustSaved ? t("accountSavedMessage") : null}
      </p>
      {account.kind === "loading" && <p role="status">{t("loading")}</p>}
      {account.kind === "error" && (
        <p role="alert" className="text-lg font-semibold">
          {t(account.message)}
        </p>
      )}
      {account.kind === "ready" && isNamed && (
        <section className="card flex flex-col gap-3 p-4">
          <p className="text-lg font-semibold">{t("signedInAsEmail", { email: isolateLtr(account.me.email ?? "—") })}</p>
          <p>{t(ROLE_LABEL_KEYS[account.me.role])}</p>
          <div className="flex flex-wrap gap-2">
            {account.me.role !== "reporter" && (
              <Link href={homePathFor(account.me.role)} className={`${secondaryButton} inline-flex items-center`}>
                {t("navConsole")}
              </Link>
            )}
            <button
              type="button"
              disabled={isSigningOut}
              onClick={() => {
                setIsSigningOut(true);
                void signOut().finally(() => {
                  setIsSigningOut(false);
                  router.push("/");
                });
              }}
              className={`${secondaryButton} disabled:opacity-40`}
            >
              {t("signOut")}
            </button>
          </div>
        </section>
      )}
      {(account.kind === "signed_out" || (account.kind === "ready" && !isNamed)) && (
        <>
          <SaveAccountForm onSaved={() => setIsJustSaved(true)} />
          <section aria-labelledby="already-saved-heading" className="flex flex-col gap-2">
            <h2 id="already-saved-heading" className="text-lg font-bold">
              {t("alreadySavedTitle")}
            </h2>
            <p>{t("alreadySavedBody")}</p>
            <Link href="/login" className={`${secondaryButton} inline-flex w-fit items-center`}>
              {t("signInTitle")}
            </Link>
          </section>
        </>
      )}
      {account.kind === "ready" && <MyActivity key={`${account.me.isAnonymous}:${account.me.email ?? ""}`} />}
    </div>
  );
}
