"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { CamelWalk } from "@/components/home/camel-walk";
import { ImpactNumbers } from "@/components/home/impact-numbers";
import { Features, HowItWorks, OpenDataAndStaff } from "@/components/home/landing-sections";
import { MyActivity } from "@/components/home/my-activity";
import { Onboarding } from "@/components/home/onboarding";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { preloadFaceDetector } from "@/lib/privacy/face-blur";
import { Icon } from "@/components/nav/icons";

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
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-12">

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
              <Icon name="camera" className="h-6 w-6" />
              {t("reportWaste")}
            </Link>
            <Link href="/map" className="inline-flex min-h-12 items-center px-2 text-lg font-bold underline underline-offset-4">
              {t("viewMap")}
            </Link>
          </div>
          <Onboarding returnFocusTo={heroHeading} />
          <p className="text-sm">{t("privacyNote")}</p>
        </div>
        <div className="relative overflow-hidden rounded-2xl shadow-[var(--shadow-lift)]">
          <Image
            src="/illustrations/hero.webp"
            width={1536}
            height={1024}
            alt=""
            priority
            sizes="(min-width: 768px) 50vw, 100vw"
            className="hero-pan h-64 w-full object-cover object-right sm:h-80 md:h-full"
          />
        </div>
      </section>

      <CamelWalk />
      <ImpactNumbers />
      <HowItWorks />
      <Features />
      <OpenDataAndStaff />

      {/* Last: it loads after first paint and must not push anything above it around. */}
      <MyActivity />
    </div>
  );
}
