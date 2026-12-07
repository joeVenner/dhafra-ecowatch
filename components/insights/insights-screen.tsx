"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { LanguageToggle } from "@/components/language-toggle";
import { getInsights } from "@/lib/insights/client-api";
import type { Insights } from "@/lib/insights/aggregate";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { WASTE_TYPE_LABELS, type MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { BarList, ColumnChart } from "./bar-list";
import { BrandMark } from "@/components/brand/brand-mark";

type State =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: MessageKey }
  | { readonly kind: "ready"; readonly insights: Insights };

const HOURS_PER_DAY = 24;

function Panel({ id, title, children }: { readonly id: string; readonly title: string; readonly children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 card p-4">
      <h2 id={id} className="text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** US-7 insights: headline numbers, five charts, hotspots and the US-8 downloads. */
export function InsightsScreen() {
  const { t, language } = useI18n();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let isCancelled = false;
    getInsights()
      .then((insights) => !isCancelled && setState({ kind: "ready", insights }))
      .catch((error: unknown) => {
        if (!isCancelled) {
          setState({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
        }
      });
    return () => {
      isCancelled = true;
    };
  }, []);

  const locale = language === "ar" ? "ar-AE" : "en-AE";
  const number = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1 });
  const duration = (hours: number | null) => {
    if (hours === null) {
      return t("notYet");
    }
    return hours < 48 ? t("durationHours", { value: number(hours) }) : t("durationDays", { value: number(hours / HOURS_PER_DAY) });
  };
  const dayLabel = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <main className="screen-in mx-auto flex min-h-dvh max-w-4xl flex-col gap-5 p-4">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" className="flex min-h-12 items-center gap-2 text-lg font-bold underline-offset-4 hover:underline">
          <BrandMark className="h-8 w-8" />
          {t("appName")}
        </Link>
        <LanguageToggle />
      </header>
      <h1 className="text-3xl font-extrabold">{t("insightsTitle")}</h1>
      <p className="text-base">{t("insightsIntro")}</p>

      {state.kind === "loading" && <p role="status">{t("loading")}</p>}
      {state.kind === "error" && (
        <p role="alert" className="text-lg font-semibold">
          {t(state.message)}
        </p>
      )}

      {state.kind === "ready" && (
        <InsightsBody insights={state.insights} number={number} duration={duration} dayLabel={dayLabel} />
      )}

      <section aria-labelledby="download-heading" className="flex flex-col gap-3 rounded-2xl border-2 border-ink/30 p-4">
        <h2 id="download-heading" className="text-lg font-bold">
          {t("downloadTitle")}
        </h2>
        <p className="text-sm">{t("downloadNote")}</p>
        <div className="flex flex-wrap gap-3">
          <a href="/api/export.csv" download className="inline-flex min-h-12 items-center rounded-full bg-ink px-5 font-bold text-sand focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus">
            {t("downloadCsv")}
          </a>
          <a href="/api/export.geojson" download className="inline-flex min-h-12 items-center rounded-full border-2 border-ink px-5 font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus">
            {t("downloadGeoJson")}
          </a>
        </div>
      </section>

      <footer className="flex flex-wrap gap-6 pb-4">
        <Link href="/map" className="inline-flex min-h-12 items-center text-base font-semibold underline underline-offset-4">
          {t("viewMap")}
        </Link>
      </footer>
    </main>
  );
}

function InsightsBody({
  insights,
  number,
  duration,
  dayLabel,
}: {
  readonly insights: Insights;
  readonly number: (value: number) => string;
  readonly duration: (hours: number | null) => string;
  readonly dayLabel: (date: string) => string;
}) {
  const { t, language } = useI18n();
  const { totals } = insights;
  const tiles: readonly (readonly [MessageKey, string])[] = [
    ["statSpots", number(totals.spots)],
    ["statusOpen", number(totals.open)],
    ["statusInProgress", number(totals.inProgress)],
    ["statusCleaned", number(totals.cleaned)],
    ["totalReports", number(totals.reports)],
    ["statMedianClean", duration(insights.medianHoursToClean)],
    ["statKgRemoved", number(totals.kgRemoved)],
    ["statBagsFilled", number(totals.bagsFilled)],
  ];

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="card p-3">
            <dt className="text-sm font-semibold">{t(label)}</dt>
            <dd className="text-2xl font-extrabold">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel id="chart-waste" title={t("chartWasteTypes")}>
          {insights.wasteTypes.length === 0 ? (
            <p>{t("noData")}</p>
          ) : (
            <BarList
              bars={insights.wasteTypes.map(({ type, count }) => ({ key: type, label: WASTE_TYPE_LABELS[type][language], value: count }))}
              formatValue={number}
            />
          )}
        </Panel>

        <Panel id="chart-hotspots" title={t("hotspotsTitle")}>
          {insights.hotspots.length === 0 ? (
            <p>{t("noHotspots")}</p>
          ) : (
            <ol className="flex list-decimal flex-col gap-2 ps-6">
              {insights.hotspots.map((hotspot) => (
                <li key={`${hotspot.lat},${hotspot.lng}`}>
                  <span className="font-semibold">
                    {t("hotspotItem", { count: number(hotspot.reportCount), lat: hotspot.lat.toFixed(3), lng: hotspot.lng.toFixed(3) })}
                  </span>
                  <span className="block text-sm">{hotspot.wasteTypes.map((type) => WASTE_TYPE_LABELS[type][language]).join(" · ")}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel id="chart-day" title={t("chartByDay")}>
          <ColumnChart
            bars={insights.reportsByDay.map(({ date, count }) => ({ key: date, label: dayLabel(date), value: count }))}
            formatValue={number}
            labelEvery={3}
          />
        </Panel>

        <Panel id="chart-hour" title={t("chartByHour")}>
          <ColumnChart
            bars={insights.reportsByHour.map((count, hour) => ({ key: String(hour), label: String(hour).padStart(2, "0"), value: count }))}
            formatValue={number}
            labelEvery={6}
            labelFromStart
          />
        </Panel>

        <Panel id="chart-language" title={t("chartLanguages")}>
          <BarList
            bars={[
              { key: "ar", label: t("languageArabic"), value: insights.languages.ar },
              { key: "en", label: t("languageEnglish"), value: insights.languages.en },
              { key: "unknown", label: t("languageUnknown"), value: insights.languages.unknown },
            ]}
            formatValue={number}
          />
        </Panel>

        <Panel id="chart-channel" title={t("chartChannels")}>
          <BarList
            bars={[
              { key: "web", label: t("channelWeb"), value: insights.channels.web },
              { key: "qr", label: t("channelQr"), value: insights.channels.qr },
              { key: "whatsapp", label: t("channelWhatsapp"), value: insights.channels.whatsapp },
            ]}
            formatValue={number}
          />
        </Panel>
      </div>
    </>
  );
}
