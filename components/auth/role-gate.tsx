"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { homePathFor, type Role } from "@/lib/auth/roles";
import { useAccount } from "@/lib/auth/use-account";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { Me } from "@/lib/responders/client-api";
import { ROLE_LABEL_KEYS } from "./role-label";

const button =
  "inline-flex min-h-12 w-fit items-center rounded-xl bg-ink px-5 font-bold text-sand focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";

/**
 * Shows a panel only to the roles it is for. This is a convenience for people: the API
 * routes behind every panel check the role again on the server.
 */
export function RoleGate({
  allowed,
  children,
}: {
  readonly allowed: readonly Role[];
  readonly children: (me: Me, token: string) => ReactNode;
}) {
  const { t } = useI18n();
  const account = useAccount();

  if (account.kind === "loading") {
    return <p role="status">{t("loading")}</p>;
  }
  if (account.kind === "error") {
    return (
      <p role="alert" className="text-lg font-semibold">
        {t(account.message)}
      </p>
    );
  }
  const isNamedAccount = account.kind === "ready" && !account.me.isAnonymous;
  if (account.kind === "ready" && allowed.includes(account.me.role) && (isNamedAccount || account.me.role === "responder")) {
    return <>{children(account.me, account.token)}</>;
  }

  const roles = allowed.map((role) => t(ROLE_LABEL_KEYS[role])).join(", ");
  return (
    <section className="card flex flex-col gap-3 p-4">
      <p className="text-lg font-semibold">{t("pageForRoles", { roles })}</p>
      {isNamedAccount ? (
        <Link href={homePathFor(account.me.role)} className={button}>
          {t("myPanel")}
        </Link>
      ) : (
        <>
          <p>{t("signInToContinue")}</p>
          <Link href="/login" className={button}>
            {t("signInTitle")}
          </Link>
        </>
      )}
    </section>
  );
}
