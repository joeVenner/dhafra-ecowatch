"use client";

import Image from "next/image";
import Link from "next/link";
import type { RefObject } from "react";
import { Icon } from "@/components/nav/icons";
import { useI18n } from "@/lib/i18n/i18n-provider";

/**
 * Full-width hero. The art fills the screen edge to edge; a sand gradient keeps the text readable
 * (from below on phones, from the reading side on wider screens). In Arabic the art is mirrored so
 * the open sky stays behind the text. "Report waste" is the first action on every screen size.
 */
export function Hero({ headingRef }: { readonly headingRef: RefObject<HTMLHeadingElement | null> }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="hero-heading" className="full-bleed relative -mt-4 overflow-hidden">
      <div className="absolute inset-0 rtl:-scale-x-100">
        <Image
          src="/illustrations/hero-wide.webp"
          fill
          priority
          sizes="100vw"
          alt=""
          className="hero-pan object-cover object-[70%_center] md:object-center"
        />
      </div>
      <div className="absolute inset-0 bg-linear-to-t from-sand from-35% via-sand/75 to-sand/0 md:bg-linear-to-r md:from-sand md:from-25% md:via-sand/80 md:to-sand/0 md:rtl:bg-linear-to-l" />
      <div className="relative mx-auto flex min-h-[min(88svh,780px)] max-w-6xl flex-col justify-end px-4 pb-10 pt-32 sm:pt-48 md:justify-center md:pb-24 md:pt-24">
        <div className="flex max-w-xl flex-col gap-5">
          <p className="chip w-fit bg-paper/80 text-ink ring-1 ring-inset ring-line backdrop-blur">
            <Icon name="pin" className="h-3.5 w-3.5" />
            {t("heroEyebrow")}
          </p>
          <h1 id="hero-heading" ref={headingRef} tabIndex={-1} className="text-4xl font-extrabold leading-[1.08] outline-none sm:text-5xl lg:text-6xl">
            {t("tagline")}
          </h1>
          <p className="max-w-md text-lg text-ink/80">{t("heroSubtitle")}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/report" className="btn btn-primary btn-lg flex-1 sm:flex-none">
              <Icon name="camera" className="h-5 w-5" />
              {t("reportWaste")}
            </Link>
            <Link href="/map" className="btn btn-secondary btn-lg bg-paper/80 backdrop-blur">
              <Icon name="map" className="h-5 w-5" />
              {t("viewMap")}
            </Link>
          </div>
          <p className="flex max-w-md items-start gap-2 text-sm text-muted">
            <Icon name="eyeoff" className="mt-0.5 h-4 w-4 shrink-0" />
            {t("privacyNote")}
          </p>
        </div>
      </div>
    </section>
  );
}
