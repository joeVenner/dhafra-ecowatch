"use client";

import Link from "next/link";
import { BrandMark } from "@/components/brand/brand-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { AccountMenu } from "./account-menu";

/** Shared header for panels: brand home link, account menu, language toggle. */
export function AppHeader() {
  const { t } = useI18n();
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <Link href="/" className="flex min-h-12 items-center gap-2 text-lg font-bold underline-offset-4 hover:underline">
        <BrandMark className="h-8 w-8" />
        {t("appName")}
      </Link>
      <div className="flex flex-wrap items-center gap-2">
        <AccountMenu />
        <LanguageToggle />
      </div>
    </header>
  );
}
