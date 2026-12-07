"use client";

import Link from "next/link";
import { useEffect } from "react";
import { MyActivity } from "@/components/home/my-activity";
import { LanguageToggle } from "@/components/language-toggle";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { preloadFaceDetector } from "@/lib/privacy/face-blur";

export function HomeScreen() {
  const { t } = useI18n();

  // Start downloading the face-blur model while the reporter reads this screen.
  useEffect(() => {
    void preloadFaceDetector().catch(() => undefined);
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-8 p-6">
      <header className="flex items-center justify-between gap-4">
        <p className="text-lg font-bold">{t("appName")}</p>
        <LanguageToggle />
      </header>

      <section className="flex flex-1 flex-col justify-center gap-6">
        <h1 className="text-4xl font-extrabold leading-tight">{t("tagline")}</h1>
        <p className="text-lg">{t("howItWorks")}</p>
        <Link
          href="/report"
          className="flex min-h-16 items-center justify-center gap-3 rounded-2xl bg-ink px-6 text-2xl font-bold text-sand focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <span aria-hidden="true">📷</span>
          {t("reportWaste")}
        </Link>
        <p className="text-sm">{t("privacyNote")}</p>
      </section>

      <footer className="flex flex-wrap gap-6 pb-4">
        <Link href="/map" className="inline-flex min-h-12 items-center text-base font-semibold underline underline-offset-4">
          {t("viewMap")}
        </Link>
        <Link href="/insights" className="inline-flex min-h-12 items-center text-base font-semibold underline underline-offset-4">
          {t("insightsLink")}
        </Link>
        <Link href="/responder" className="inline-flex min-h-12 items-center text-base font-semibold underline underline-offset-4">
          {t("responderLink")}
        </Link>
      </footer>

      {/* Below the links: it loads after first paint and must not push them under a thumb. */}
      <MyActivity />
    </main>
  );
}
