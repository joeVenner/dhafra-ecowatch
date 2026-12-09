"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/nav/icons";
import { shareOrNull, TRUST_MIN_TYPE_SUPPORT, type AiTrust, type TypeStat } from "@/lib/ai-trust/aggregate";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { WASTE_TYPE_LABELS, type MessageKey } from "@/lib/i18n/messages";
import { BarList } from "@/components/insights/bar-list";
import { useAiTrust } from "./use-ai-trust";

function useNumber(): (value: number) => string {
  const { language } = useI18n();
  const locale = language === "ar" ? "ar-AE" : "en-AE";
  return (value) => value.toLocaleString(locale, { maximumFractionDigits: 1 });
}

function Panel({ id, title, children }: { readonly id: string; readonly title: string; readonly children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card flex flex-col gap-3 p-5">
      <h2 id={id} className="text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * A rate with its count ("82%, 41 of 50"), or "collecting" while there are too few real
 * cases. Never shows a rate computed from a handful of reports.
 */
export function TrustRate({ part, total, min, size = "lg" }: { readonly part: number; readonly total: number; readonly min: number; readonly size?: "lg" | "xl" }) {
  const { t } = useI18n();
  const number = useNumber();
  const share = shareOrNull(part, total);
  if (share === null) {
    return <p className="text-sm font-semibold text-muted">{t("aiTrustCollecting", { count: number(total), min: number(min) })}</p>;
  }
  return (
    <p className="flex flex-col">
      <span className={`font-extrabold num ${size === "xl" ? "text-5xl" : "text-3xl"}`}>{number(share)}%</span>
      <span className="text-sm text-muted">{t("aiTrustOutOf", { part: number(part), total: number(total) })}</span>
    </p>
  );
}

function TypeRow({ stat }: { readonly stat: TypeStat }) {
  const { t, language } = useI18n();
  const number = useNumber();
  const total = Math.max(1, stat.kept + stat.removed + stat.added);
  const segments: readonly (readonly [MessageKey, number, string])[] = [
    ["aiTrustKept", stat.kept, "bg-ink"],
    ["aiTrustRemoved", stat.removed, "bg-danger"],
    ["aiTrustAdded", stat.added, "bg-warn"],
  ];
  return (
    <li className="flex flex-col gap-1.5">
      <p className="font-semibold">{WASTE_TYPE_LABELS[stat.type][language]}</p>
      {/* The bar is a picture of the numbers written next to it; the text carries the meaning. */}
      <div aria-hidden="true" className="flex h-3 overflow-hidden rounded-full bg-ink/10">
        {segments.map(([key, value, color]) => (
          <span key={key} className={`${color} h-full`} style={{ width: `${(value / total) * 100}%` }} />
        ))}
      </div>
      <p className="flex flex-wrap gap-x-4 text-sm">
        {segments.map(([key, value]) => (
          <span key={key}>
            <span className="font-bold num">{number(value)}</span> {t(key)}
          </span>
        ))}
      </p>
    </li>
  );
}

function TrustBody({ trust }: { readonly trust: AiTrust }) {
  const { t, language } = useI18n();
  const number = useNumber();
  const { photos, confirmations, cleanups, minSample } = trust;

  return (
    <>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card flex flex-col gap-1 p-4">
          <dt className="text-sm font-semibold">{t("aiTrustPhotos")}</dt>
          <dd className="flex flex-col">
            <span className="text-3xl font-extrabold num">{number(photos.count)}</span>
            {photos.medianSeconds !== null && <span className="text-sm text-muted">{t("aiTrustMedianTime", { seconds: number(photos.medianSeconds) })}</span>}
          </dd>
        </div>
        <div className="card flex flex-col gap-1 p-4">
          <dt className="text-sm font-semibold">{t("aiTrustAccepted")}</dt>
          <dd>
            <TrustRate part={confirmations.acceptedUnchanged} total={confirmations.count} min={minSample} />
          </dd>
        </div>
        <div className="card flex flex-col gap-1 p-4">
          <dt className="text-sm font-semibold">{t("aiTrustCleanupAgreed")}</dt>
          <dd>
            </dd>
        </div>
        <div className="card flex flex-col gap-1 p-4">
          <dt className="text-sm font-semibold">{t("aiTrustFlagged")}</dt>
          <dd className="flex flex-col">
            <span className="text-3xl font-extrabold num">{number(photos.flagged)}</span>
            <span className="text-sm text-muted">{t("aiTrustFlaggedNote")}</span>
          </dd>
        </div>
      </dl>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel id="trust-types" title={t("aiTrustTypesTitle")}>
          {confirmations.types.length > 0 ? (
            <ul role="list" className="flex flex-col gap-4">
              {confirmations.types.map((stat) => (
                <TypeRow key={stat.type} stat={stat} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">
              {confirmations.count < minSample
                ? t("aiTrustCollecting", { count: number(confirmations.count), min: number(minSample) })
                : t("aiTrustTypesWaiting", { min: number(TRUST_MIN_TYPE_SUPPORT) })}
            </p>
          )}
          <p className="text-xs text-muted">{t("aiTrustTypesNote", { min: number(TRUST_MIN_TYPE_SUPPORT) })}</p>
        </Panel>

        <Panel id="trust-corrections" title={t("aiTrustCorrectionsTitle")}>
          {confirmations.corrections.length > 0 ? (
            <ul role="list" className="flex flex-col gap-3">
              {confirmations.corrections.map((correction) => (
                <li key={`${correction.from}-${correction.to}`} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2 last:border-0">
                  <span>
                    {t("aiTrustCorrection", { from: WASTE_TYPE_LABELS[correction.from][language], to: WASTE_TYPE_LABELS[correction.to][language] })}
                  </span>
                  <span className="text-sm font-bold num">{t("aiTrustCorrectionCount", { count: number(correction.count) })}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{t("aiTrustNoCorrections")}</p>
          )}
        </Panel>

        <Panel id="trust-confidence" title={t("aiTrustConfidenceTitle")}>
          <BarList
            bars={[
              { key: "high", label: t("aiTrustConfidenceHigh"), value: photos.confidence.high },
              { key: "medium", label: t("aiTrustConfidenceMedium"), value: photos.confidence.medium },
              { key: "low", label: t("aiTrustConfidenceLow"), value: photos.confidence.low },
            ]}
            formatValue={number}
          />
        </Panel>

        <Panel id="trust-cleanups" title={t("aiTrustCleanupsTitle")}>
          <TrustRate part={cleanups.agreed} total={cleanups.count} min={minSample} />
          <BarList
            bars={[
              { key: "cleaned", label: t("aiTrustVerdictCleaned"), value: cleanups.byVerdict.cleaned },
              { key: "partial", label: t("aiTrustVerdictPartial"), value: cleanups.byVerdict.partial },
              { key: "not_cleaned", label: t("aiTrustVerdictNotCleaned"), value: cleanups.byVerdict.not_cleaned },
            ]}
            formatValue={number}
          />
        </Panel>
      </div>
    </>
  );
}

/** /ai: the live trust panel. Public, real reports only, every rate with its count. */
export function AiTrustScreen() {
  const { t } = useI18n();
  const state = useAiTrust();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-dune">
          <Icon name="sparkle" className="h-4 w-4" />
          {t("aiTrustEyebrow")}
        </p>
        <h1 className="text-3xl font-extrabold md:text-4xl">{t("aiTrustTitle")}</h1>
        <p className="max-w-prose text-base text-ink/80">{t("aiTrustIntro")}</p>
      </header>

      {state.kind === "loading" && <p role="status">{t("loading")}</p>}
      {state.kind === "error" && (
        <p role="alert" className="text-lg font-semibold">
          {t(state.message)}
        </p>
      )}
      {state.kind === "ready" && <TrustBody trust={state.trust} />}

      <section aria-labelledby="trust-read" className="rounded-2xl bg-ink/[0.04] p-5">
        <h2 id="trust-read" className="flex items-center gap-2 text-lg font-bold">
          <Icon name="info" className="h-5 w-5" />
          {t("aiTrustHowToRead")}
        </h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed">{t("aiTrustHowToReadBody")}</p>
      </section>

      <footer className="flex flex-wrap gap-6 pb-4">
        <Link href="/insights" className="link inline-flex min-h-11 items-center">
          {t("navInsights")}
        </Link>
      </footer>
    </div>
  );
}
