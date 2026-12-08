"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AccountMenu } from "@/components/auth/account-menu";
import { BrandMark } from "@/components/brand/brand-mark";
import { HomeStats } from "@/components/home/home-stats";
import { MyActivity } from "@/components/home/my-activity";
import { LanguageToggle } from "@/components/language-toggle";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { preloadFaceDetector } from "@/lib/privacy/face-blur";

const STEPS: readonly MessageKey[] = ["stepReport", "stepClean", "stepLearn"];

const footerLink = "inline-flex min-h-12 items-center text-base font-semibold underline underline-offset-4";

export function HomeScreen() {
  const { t } = useI18n();

  // Start downloading the face-blur model while the reporter reads this screen.
  useEffect(() => {
    void preloadFaceDetector().catch(() => undefined);
  }, []);

  return (
    <main className="screen-in mx-auto flex min-h-dvh max-w-lg flex-col gap-8 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-3 text-lg font-bold">
          <BrandMark />
          {t("appName")}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <AccountMenu />
          <LanguageToggle />
        </div>
      </header>

      <section className="flex flex-1 flex-col justify-center gap-6">
        <h1 className="text-4xl font-extrabold leading-tight">{t("tagline")}</h1>
        <Link
          href="/report"
          className="flex min-h-16 items-center justify-center gap-3 rounded-2xl bg-ink px-6 text-2xl font-bold text-sand transition-transform focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus active:scale-[0.98]"
        >
          <span aria-hidden="true">📷</span>
          {t("reportWaste")}
        </Link>
        <HomeStats />

        <section aria-labelledby="how-heading" className="card flex flex-col gap-3 p-4">
          <h2 id="how-heading" className="text-lg font-bold">
            {t("howItWorksTitle")}
          </h2>
          <ol className="flex flex-col gap-3">
            {STEPS.map((step, index) => (
              <li key={step} className="flex items-start gap-3">
                <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-warn font-bold text-ink">
                  {index + 1}
                </span>
                <span className="pt-1">{t(step)}</span>
              </li>
            ))}
          </ol>
        </section>

        <p className="text-sm">{t("privacyNote")}</p>
      </section>

      <footer className="flex flex-wrap gap-6 pb-4">
        <Link href="/map" className={footerLink}>
          {t("viewMap")}
        </Link>
        <Link href="/insights" className={footerLink}>
          {t("insightsLink")}
        </Link>
        <Link href="/responder" className={footerLink}>
          {t("responderLink")}
        </Link>
      </footer>

      {/* Below the links: it loads after first paint and must not push them under a thumb. */}
      <MyActivity />
    </main>
  );
}
