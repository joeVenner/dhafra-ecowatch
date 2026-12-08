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
      <Link href={homePathFor(account.me.role)} className="btn btn-primary btn-sm">
        <Icon name="grid" className="h-4 w-4" />
        {t("navConsole")}
      </Link>
    );
  }
  if (pathname === "/login" || (account.kind === "ready" && !account.me.isAnonymous)) {
    return null;
  }
  return (
    <Link href="/login" className="btn btn-quiet btn-sm">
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
      <header className="sticky top-0 z-30 border-b border-line bg-sand/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 text-[17px] font-bold tracking-tight">
            <BrandMark className="h-8 w-8" />
            <span className="hidden sm:inline">{t("appName")}</span>
          </Link>
          <nav aria-label={t("navMain")} className="hidden h-full md:block">
            <ul className="flex h-full items-center gap-1">
              {SITE_NAV.map((item) => {
                const isCurrent = isCurrentPath(pathname, item.href);
                return (
                  <li key={item.href} className="h-full">
                    <Link
                      href={item.href}
                      aria-current={isCurrent ? "page" : undefined}
                      className={`relative flex h-full items-center px-3 text-[15px] transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-focus ${
                        isCurrent ? "font-semibold text-ink after:bg-ink" : "font-medium text-muted hover:text-ink"
                      }`}
                    >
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
        <nav aria-label={t("navMain")} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
          <ul className="mx-auto grid max-w-lg grid-cols-5">
            {SITE_NAV.map((item) => {
              const isCurrent = isCurrentPath(pathname, item.href);
              const isReport = item.href === "/report";
              return (
                <li key={item.href} className="flex justify-center">
                  <Link
                    href={item.href}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`relative flex min-h-14 w-full flex-col items-center justify-center gap-1 text-[11px] focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-focus ${
                      isCurrent ? "font-semibold text-ink" : "font-medium text-muted"
                    }`}
                  >
                    {isCurrent && <span aria-hidden="true" className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-ink" />}
                    <span className={`flex items-center justify-center ${isReport ? "h-8 w-10 rounded-lg bg-ink text-sand" : "h-8 w-10"}`}>
                      <Icon name={item.icon} className="h-5 w-5" />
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
