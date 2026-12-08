"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { homePathFor, isStaffSession } from "@/lib/auth/roles";
import { useAccount } from "@/lib/auth/use-account";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { isCurrentPath, SITE_NAV } from "@/lib/nav/sections";
import { Icon } from "./icons";

const pill =
  "inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-ink px-4 text-sm font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** Flows that use the whole screen (camera, forms with a bottom action): no tab bar there. */
const FULL_SCREEN_FLOWS = ["/report"];

/** Staff see one way into their console; everyone else a quiet staff sign-in link. */
function StaffEntry() {
  const { t } = useI18n();
  const pathname = usePathname();
  const account = useAccount();
  if (account.kind === "loading") {
    return null;
  }
  if (account.kind === "ready" && isStaffSession(account.me)) {
    return (
      <Link href={homePathFor(account.me.role)} className={`${pill} bg-ink text-sand`}>
        <Icon name="grid" className="h-4 w-4" />
        {t("navConsole")}
      </Link>
    );
  }
  if (pathname === "/login" || (account.kind === "ready" && !account.me.isAnonymous)) {
    return null;
  }
  return (
    <Link href="/login" className={pill}>
      {t("staffSignIn")}
    </Link>
  );
}

/**
 * Frame for every public page: a top bar (brand, main links on wide screens, staff entry, language)
 * and, on phones, a bottom tab bar with the same five places so nothing is more than one tap away.
 */
export function SiteChrome({ children }: { readonly children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const hasTabBar = !FULL_SCREEN_FLOWS.some((flow) => isCurrentPath(pathname, flow));

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b-2 border-ink/10 bg-sand/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/" className="flex min-h-12 items-center gap-2 text-lg font-bold">
            <BrandMark className="h-8 w-8" />
            <span className="hidden sm:inline">{t("appName")}</span>
          </Link>
          <nav aria-label={t("navMain")} className="hidden md:block">
            <ul className="flex items-center gap-1">
              {SITE_NAV.map((item) => {
                const isCurrent = isCurrentPath(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isCurrent ? "page" : undefined}
                      className={`flex min-h-11 items-center gap-2 rounded-full px-4 font-bold focus-visible:outline-4 focus-visible:outline-focus ${
                        isCurrent ? "bg-ink text-sand" : "hover:bg-ink/10"
                      }`}
                    >
                      <Icon name={item.icon} />
                      {t(item.label)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="flex items-center gap-2">
            <StaffEntry />
            <LanguageToggle />
          </div>
        </div>
      </header>

      <main className={`screen-in mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 ${hasTabBar ? "pb-28 md:pb-8" : ""}`}>{children}</main>

      {hasTabBar && (
        <nav aria-label={t("navMain")} className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-ink/15 bg-sand/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
          <ul className="mx-auto grid max-w-lg grid-cols-5">
            {SITE_NAV.map((item) => {
              const isCurrent = isCurrentPath(pathname, item.href);
              const isReport = item.href === "/report";
              return (
                <li key={item.href} className="flex justify-center">
                  <Link
                    href={item.href}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`flex min-h-16 w-full flex-col items-center justify-center gap-0.5 text-xs font-bold focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-focus ${
                      isCurrent ? "text-ink" : "text-ink/70"
                    }`}
                  >
                    <span
                      className={`flex items-center justify-center rounded-full ${
                        isReport ? "-mt-6 h-14 w-14 bg-ink text-sand shadow-lg" : `h-8 w-12 ${isCurrent ? "bg-ink/10" : ""}`
                      }`}
                    >
                      <Icon name={item.icon} className={isReport ? "h-7 w-7" : "h-5 w-5"} />
                    </span>
                    {t(item.label)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}
