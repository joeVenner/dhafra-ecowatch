"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { LanguageToggle } from "@/components/language-toggle";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { CleanupFlow } from "./cleanup-flow";
import { BrandMark } from "@/components/brand/brand-mark";

export function CleanupScreen() {
  const { t } = useI18n();
  const params = useParams<{ spotId: string }>();
  return (
    <main className="screen-in mx-auto flex min-h-dvh max-w-lg flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-4">
        <Link href="/console/work" className="flex min-h-12 items-center gap-2 text-lg font-bold underline-offset-4 hover:underline">
          <BrandMark className="h-8 w-8" />
          {t("appName")}
        </Link>
        <LanguageToggle />
      </header>
      <CleanupFlow key={params.spotId} spotId={params.spotId} />
    </main>
  );
}
