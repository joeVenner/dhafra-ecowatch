"use client";

import Image from "next/image";
import Link from "next/link";
import { Icon, type IconName } from "@/components/nav/icons";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";

const STEPS: readonly { readonly text: MessageKey; readonly image: string }[] = [
  { text: "stepReport", image: "/illustrations/onboard-photo.webp" },
  { text: "stepClean", image: "/illustrations/onboard-clean.webp" },
  { text: "stepLearn", image: "/illustrations/onboard-map.webp" },
];

const FEATURES: readonly { readonly title: MessageKey; readonly body: MessageKey; readonly icon: IconName }[] = [
  { title: "featureAiTitle", body: "featureAiBody", icon: "sparkle" },
  { title: "featurePrivacyTitle", body: "featurePrivacyBody", icon: "eyeoff" },
  { title: "featureTeamTitle", body: "featureTeamBody", icon: "check" },
  { title: "featureOpenTitle", body: "featureOpenBody", icon: "chart" },
];

function SectionHeading({ id, title, lead }: { readonly id: string; readonly title: MessageKey; readonly lead?: MessageKey }) {
  const { t } = useI18n();
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <h2 id={id} className="text-3xl font-extrabold leading-tight">
        {t(title)}
      </h2>
      {lead && <p className="text-base text-ink/75">{t(lead)}</p>}
    </div>
  );
}

export function HowItWorks() {
  const { t, language } = useI18n();
  return (
    <section aria-labelledby="how-heading" className="flex flex-col gap-8">
      <SectionHeading id="how-heading" title="howItWorksTitle" lead="howItWorksLead" />
      <ol role="list" className="grid gap-5 sm:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step.text} className="card flex flex-col overflow-hidden">
            {/* The square art is shown whole on its own cream (#f7ecdb), so nothing is cut at the edges. */}
            <div className="relative aspect-[4/3] bg-[#f7ecdb]">
              <Image src={step.image} alt="" fill sizes="(min-width: 640px) 30vw, 100vw" className="object-contain p-3" />
            </div>
            <div className="flex gap-3 p-5">
              <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-ink text-sm font-bold text-sand num">
                {(index + 1).toLocaleString(language === "ar" ? "ar-AE" : "en-AE")}
              </span>
              <span className="text-[15px] leading-relaxed">{t(step.text)}</span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Features() {
  const { t } = useI18n();
  return (
    <section aria-labelledby="features-heading" className="flex flex-col gap-8">
      <SectionHeading id="features-heading" title="featuresTitle" />
      <ul role="list" className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {FEATURES.map((feature) => (
          <li key={feature.title} className="flex gap-4">
            <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-paper text-ink shadow-soft ring-1 ring-line">
              <Icon name={feature.icon} className="h-5 w-5" />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="text-base font-bold">{t(feature.title)}</h3>
              <p className="text-[15px] leading-relaxed text-ink/75">{t(feature.body)}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OpenDataAndStaff() {
  const { t } = useI18n();
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1.2fr]">
      <section aria-labelledby="open-data-heading" className="card flex flex-col gap-4 p-6">
        <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-xl bg-sand-deep text-ink">
          <Icon name="globe" className="h-5 w-5" />
        </span>
        <h2 id="open-data-heading" className="text-2xl font-extrabold">
          {t("openDataTitle")}
        </h2>
        <p className="text-[15px] text-ink/75">{t("openDataBody")}</p>
        <div className="mt-auto flex flex-wrap gap-2">
          <Link href="/map" className="btn btn-secondary btn-sm">
            <Icon name="map" className="h-4 w-4" />
            {t("viewMap")}
          </Link>
          <Link href="/insights" className="btn btn-secondary btn-sm">
            <Icon name="chart" className="h-4 w-4" />
            {t("insightsLink")}
          </Link>
          <a href="/api/export.csv" download className="btn btn-quiet btn-sm">
            {t("downloadCsv")}
          </a>
          <a href="/api/export.geojson" download className="btn btn-quiet btn-sm">
            {t("downloadGeoJson")}
          </a>
        </div>
      </section>
      <section aria-labelledby="staff-heading" className="relative overflow-hidden rounded-2xl bg-ink text-sand shadow-lift">
        <Image src="/illustrations/console.webp" alt="" fill sizes="(min-width: 768px) 55vw, 100vw" className="object-cover opacity-35" />
        <div className="absolute inset-0 bg-linear-to-t from-ink via-ink/80 to-ink/30" />
        <div className="relative flex h-full min-h-72 flex-col justify-end gap-3 p-6">
          <h2 id="staff-heading" className="text-2xl font-extrabold">
            {t("staffTitle")}
          </h2>
          <p className="max-w-md text-[15px] text-sand/85">{t("staffBody")}</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/login" className="btn bg-sand text-ink hover:bg-white focus-visible:outline-sand">
              {t("staffSignIn")}
            </Link>
            <Link href="/responder" className="btn btn-on-dark">
              {t("responderLink")}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
