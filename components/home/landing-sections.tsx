"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";

const STEPS: readonly MessageKey[] = ["stepReport", "stepClean", "stepLearn"];

const FEATURES: readonly { readonly title: MessageKey; readonly body: MessageKey; readonly icon: string }[] = [
  { title: "featureAiTitle", body: "featureAiBody", icon: "◎" },
  { title: "featurePrivacyTitle", body: "featurePrivacyBody", icon: "◐" },
  { title: "featureTeamTitle", body: "featureTeamBody", icon: "✓" },
  { title: "featureOpenTitle", body: "featureOpenBody", icon: "▦" },
];

export const pillLink =
  "inline-flex min-h-12 items-center rounded-full border-2 border-ink px-5 font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";

export function HowItWorks() {
  const { t } = useI18n();
  return (
    <section aria-labelledby="how-heading" className="flex flex-col gap-4">
      <h2 id="how-heading" className="text-2xl font-extrabold">
        {t("howItWorksTitle")}
      </h2>
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step} className="card flex flex-col gap-3 p-4">
            <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-warn text-lg font-extrabold text-ink">
              {index + 1}
            </span>
            <span>{t(step)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Features() {
  const { t } = useI18n();
  return (
    <section aria-labelledby="features-heading" className="flex flex-col gap-4">
      <h2 id="features-heading" className="text-2xl font-extrabold">
        {t("featuresTitle")}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {FEATURES.map((feature) => (
          <li key={feature.title} className="card flex gap-3 p-4">
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-xl text-sand">
              {feature.icon}
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="font-bold">{t(feature.title)}</h3>
              <p className="text-sm">{t(feature.body)}</p>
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
    <div className="grid gap-3 sm:grid-cols-2">
      <section aria-labelledby="open-data-heading" className="card flex flex-col gap-3 p-4">
        <h2 id="open-data-heading" className="text-xl font-extrabold">
          {t("openDataTitle")}
        </h2>
        <p className="text-sm">{t("openDataBody")}</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/map" className={pillLink}>
            {t("viewMap")}
          </Link>
          <Link href="/insights" className={pillLink}>
            {t("insightsLink")}
          </Link>
          <a href="/api/export.csv" download className={pillLink}>
            {t("downloadCsv")}
          </a>
          <a href="/api/export.geojson" download className={pillLink}>
            {t("downloadGeoJson")}
          </a>
        </div>
      </section>
      <section aria-labelledby="staff-heading" className="flex flex-col gap-3 rounded-2xl border-2 border-ink bg-ink p-4 text-sand">
        <h2 id="staff-heading" className="text-xl font-extrabold">
          {t("staffTitle")}
        </h2>
        <p className="text-sm">{t("staffBody")}</p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/login"
            className="inline-flex min-h-12 items-center rounded-full bg-sand px-5 font-bold text-ink focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t("staffSignIn")}
          </Link>
          <Link
            href="/responder"
            className="inline-flex min-h-12 items-center rounded-full border-2 border-sand px-5 font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {t("responderLink")}
          </Link>
        </div>
      </section>
    </div>
  );
}
