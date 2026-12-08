"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { AccountMenu } from "@/components/auth/account-menu";
import { BrandMark } from "@/components/brand/brand-mark";
import { HeroArt } from "@/components/home/hero-art";
import { ImpactNumbers } from "@/components/home/impact-numbers";
import { Features, HowItWorks, OpenDataAndStaff } from "@/components/home/landing-sections";
import { MyActivity } from "@/components/home/my-activity";
import { Onboarding } from "@/components/home/onboarding";
import { LanguageToggle } from "@/components/language-toggle";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { preloadFaceDetector } from "@/lib/privacy/face-blur";

/**
 * Landing page. "Report waste" stays the first action on every screen size: it sits right
 * under the headline, before the illustration on phones.
 */
export function HomeScreen() {
  const { t } = useI18n();
  const heroHeading = useRef<HTMLHeadingElement>(null);

  // Start downloading the face-blur model while the reporter reads this screen.
  useEffect(() => {
    void preloadFaceDetector().catch(() => undefined);
  }, []);

  return (
    <main className="screen-in mx-auto flex min-h-dvh max-w-5xl flex-col gap-12 p-5 sm:p-8">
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

      <section aria-labelledby="hero-heading" className="grid items-start gap-8 md:grid-cols-2">
        <div className="flex flex-col gap-5">
          <p className="text-sm font-bold uppercase tracking-wide">{t("heroEyebrow")}</p>
          <h1 id="hero-heading" ref={heroHeading} tabIndex={-1} className="text-4xl font-extrabold leading-tight outline-none sm:text-5xl">
            {t("tagline")}
          </h1>
          <p className="text-lg">{t("heroSubtitle")}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/report"
              className="flex min-h-16 flex-1 items-center justify-center gap-3 rounded-2xl bg-ink px-6 text-2xl font-bold text-sand transition-transform focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus active:scale-[0.98] sm:flex-none"
            >
              <span aria-hidden="true">📷</span>
              {t("reportWaste")}
            </Link>
            <Link href="/map" className="inline-flex min-h-12 items-center px-2 text-lg font-bold underline underline-offset-4">
              {t("viewMap")}
            </Link>
          </div>
          <Onboarding returnFocusTo={heroHeading} />
          <p className="text-sm">{t("privacyNote")}</p>
        </div>
        <HeroArt className="w-full" />
      </section>

      <ImpactNumbers />
      <HowItWorks />
      <Features />
      <OpenDataAndStaff />

      {/* Last: it loads after first paint and must not push anything above it around. */}
      <MyActivity />
    </main>
  );
}
