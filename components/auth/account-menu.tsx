"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { homePathFor } from "@/lib/auth/roles";
import { useAccount } from "@/lib/auth/use-account";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { signOut } from "@/lib/supabase/browser";
import { ROLE_LABEL_KEYS } from "./role-label";

const pill =
  "inline-flex min-h-11 items-center rounded-full border-2 border-ink px-4 text-sm font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";

/**
 * Signed in with an account: role, a link to the person's own panel and sign-out.
 * Anonymous or no session: a quiet "Staff sign-in" link.
 */
export function AccountMenu() {
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const account = useAccount();
  const [isSigningOut, setIsSigningOut] = useState(false);

  // Nothing while loading, so signed-in staff never see a "Staff sign-in" flash.
  if (account.kind === "loading") {
    return null;
  }
  if (account.kind !== "ready" || account.me.isAnonymous) {
    // No link to the page we are already on.
    if (pathname === "/login") {
      return null;
    }
    return (
      <Link href="/login" className={pill}>
        {t("staffSignIn")}
      </Link>
    );
  }

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut();
      router.push("/");
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href={homePathFor(account.me.role)} className={pill} aria-label={`${t("myPanel")}: ${t(ROLE_LABEL_KEYS[account.me.role])}`}>
        {t(ROLE_LABEL_KEYS[account.me.role])}
      </Link>
      <button type="button" onClick={() => void handleSignOut()} disabled={isSigningOut} className={`${pill} disabled:opacity-40`}>
        {t("signOut")}
      </button>
    </div>
  );
}
