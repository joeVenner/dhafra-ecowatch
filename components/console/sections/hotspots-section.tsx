"use client";

import { useEffect, useRef, useState } from "react";
import { BarList, ColumnChart } from "@/components/insights/bar-list";
import { Icon } from "@/components/nav/icons";
import { HOTSPOT_MIN_SPOTS, type Hotspot, type Patterns } from "@/lib/hotspots/patterns";
import type { PreventionResponse } from "@/lib/hotspots/prevention";
import { isolateLtr } from "@/lib/i18n/bidi";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { WASTE_TYPE_LABELS, type MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { draftPrevention, getHotspots } from "@/lib/responders/client-api";
import { PageHeading } from "../page-heading";
import { useStaff } from "../console-shell";

const WEEKDAYS: readonly MessageKey[] = ["weekdaySun", "weekdayMon", "weekdayTue", "weekdayWed", "weekdayThu", "weekdayFri", "weekdaySat"];

const DRAFT_FALLBACK: Readonly<Record<Exclude<PreventionResponse["status"], "ready">, MessageKey>> = {
  budget: "hotspotDraftBudget",
  user_limit: "hotspotDraftLimit",
  unavailable: "hotspotDraftUnavailable",
};

type DraftState =
  | { readonly kind: "idle" }
  | { readonly kind: "drafting" }
  | { readonly kind: "done"; readonly response: PreventionResponse }
  | { readonly kind: "error"; readonly messageKey: MessageKey };

function useNumber(): (value: number) => string {
  const { language } = useI18n();
  const locale = language === "ar" ? "ar-AE" : "en-AE";
  return (value) => value.toLocaleString(locale);
}

function CopyButton({ text }: { readonly text: string }) {
  const { t } = useI18n();
  const [isCopied, setIsCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 2000);
    } catch (error) {
      // Clipboard blocked: the text stays on screen to select by hand.
      console.warn("Copy failed", error);
    }
  };
  return (
    <button type="button" onClick={copy} className="btn btn-quiet btn-sm">
      <Icon name={isCopied ? "check" : "copy"} className="h-4 w-4" />
      <span aria-live="polite">{isCopied ? t("hotspotCopied") : t("hotspotCopy")}</span>
    </button>
  );
}

function DraftText({ label, text }: { readonly label: MessageKey; readonly text: string }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-1.5 rounded-xl bg-paper p-3 ring-1 ring-line">
      <div className="flex items-center justify-between gap-2">
        <h5 className="text-sm font-bold">{t(label)}</h5>
        <CopyButton text={text} />
      </div>
      <p className="whitespace-pre-line text-[15px]">{text}</p>
    </div>
  );
}

function HotspotCard({ hotspot, index, token }: { readonly hotspot: Hotspot; readonly index: number; readonly token: string }) {
  const { t, language } = useI18n();
  const number = useNumber();
  const [draft, setDraft] = useState<DraftState>({ kind: "idle" });
  const resultRef = useRef<HTMLDivElement>(null);
  const isDrafting = draft.kind === "drafting";
  const date = (iso: string) => new Date(iso).toLocaleDateString(language === "ar" ? "ar-AE" : "en-AE", { day: "numeric", month: "short" });
  const headingId = `hotspot-${index}`;

  useEffect(() => {
    if (draft.kind === "done" || draft.kind === "error") {
      resultRef.current?.focus();
    }
  }, [draft.kind]);

  const ask = async () => {
    if (isDrafting) {
      return;
    }
    setDraft({ kind: "drafting" });
    try {
      setDraft({ kind: "done", response: await draftPrevention(token, hotspot.key) });
    } catch (error) {
      console.warn("Prevention draft failed", error);
      setDraft({ kind: "error", messageKey: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
    }
  };

  const facts: readonly { readonly label: MessageKey; readonly value: string }[] = [
    { label: "hotspotSpots", value: number(hotspot.spots) },
    { label: "hotspotReports", value: number(hotspot.reports) },
    { label: "hotspotOpen", value: number(hotspot.open) },
    { label: "hotspotCameBack", value: number(hotspot.cameBack) },
    { label: "hotspotHighRisk", value: number(hotspot.highRisk) },
    { label: "hotspotWeekend", value: hotspot.weekendShare === null ? "–" : `${number(hotspot.weekendShare)}%` },
  ];

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-4 rounded-2xl bg-paper p-4 shadow-soft ring-1 ring-line">
      <div className="flex flex-col gap-1">
        <h3 id={headingId} className="text-lg font-bold">
          {t("hotspotTitle", { n: number(index + 1), lat: isolateLtr(hotspot.centre.lat.toFixed(3)), lng: isolateLtr(hotspot.centre.lng.toFixed(3)) })}
        </h3>
        <p className="text-sm text-muted">
          {t("hotspotSpread", { m: number(Math.max(100, Math.round(hotspot.radiusMeters / 100) * 100)) })} · {t("hotspotSeen", { first: date(hotspot.firstSeen), last: date(hotspot.lastSeen) })}
        </p>
        {hotspot.samples > 0 && <p className="text-sm text-muted">{t("hotspotSamples", { count: number(hotspot.samples) })}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {facts.map((fact) => (
          <div key={fact.label} className="rounded-xl bg-sand p-3">
            <dt className="text-sm text-muted">{t(fact.label)}</dt>
            <dd className="text-xl font-extrabold num">{fact.value}</dd>
          </div>
        ))}
      </dl>
      <ul role="list" className="flex flex-wrap gap-1.5 text-xs font-semibold">
        {hotspot.types.slice(0, 4).map((type) => (
          <li key={type.type} className="chip bg-sand-deep text-ink">
            {WASTE_TYPE_LABELS[type.type][language]} · <span className="num">{number(type.count)}</span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={ask} aria-disabled={isDrafting} className="btn btn-primary w-fit aria-disabled:opacity-60">
        <Icon name="sparkle" className="h-4 w-4" />
        {isDrafting ? t("hotspotDrafting") : t("hotspotDraft")}
      </button>
      <div ref={resultRef} tabIndex={-1} aria-busy={isDrafting} className="outline-none focus-visible:ring-2 focus-visible:ring-focus">
        {draft.kind === "error" && <p className="text-sm font-semibold text-danger">{t(draft.messageKey)}</p>}
        {draft.kind === "done" &&
          (draft.response.draft ? (
            <section aria-labelledby={`${headingId}-draft`} className="flex flex-col gap-3 rounded-2xl bg-ink p-4 text-sand">
              <h4 id={`${headingId}-draft`} className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-warn">
                <Icon name="sparkle" className="h-4 w-4" />
                {t("hotspotDraftTitle")}
              </h4>
              <div className="flex flex-col gap-2 text-ink">
                <DraftText label="hotspotSign" text={draft.response.draft.sign[language]} />
                <DraftText label="hotspotPost" text={draft.response.draft.post[language]} />
              </div>
              <p className="text-sm text-sand/85">
                <span className="font-semibold">{t("hotspotWhy")}:</span> {draft.response.draft.why[language]}
              </p>
              <p className="text-xs text-sand/75">{t("hotspotDraftNote", { model: isolateLtr(draft.response.draft.model) })}</p>
            </section>
          ) : (
            <p className="rounded-xl bg-sand-deep p-3 text-sm">{t(DRAFT_FALLBACK[draft.response.status === "ready" ? "unavailable" : draft.response.status])}</p>
          ))}
      </div>
    </article>
  );
}

/**
 * Supervisors and admins: hotspots and patterns so far, counted in plain code from rounded
 * locations, with AI-drafted prevention messages on request (budgeted, never sent).
 */
export function HotspotsSection() {
  const { t, language } = useI18n();
  const { token } = useStaff();
  const number = useNumber();
  const [patterns, setPatterns] = useState<Patterns | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);

  useEffect(() => {
    let isCancelled = false;
    getHotspots(token)
      .then((value) => {
        if (!isCancelled) {
          setPatterns(value);
        }
      })
      .catch((reason: unknown) => {
        console.warn("Hotspots unavailable", reason);
        if (!isCancelled) {
          setError(reason instanceof ReportApiError ? reason.messageKey : "errorGeneric");
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [token]);

  return (
    <>
      <PageHeading title={t("consoleHotspots")} lead={t("hotspotsLead")} status={patterns || error ? null : "loading"} error={error} />
      {patterns && (
        <>
          <p className="text-sm text-muted">{t("hotspotsBasis", { spots: number(patterns.spots), samples: number(patterns.samples) })}</p>
          <section aria-labelledby="hotspots-list-heading" className="flex flex-col gap-4">
            <h2 id="hotspots-list-heading" className="sr-only">
              {t("consoleHotspots")}
            </h2>
            {patterns.hotspots.length === 0 ? (
              <p className="text-sm">{t("hotspotsNone", { min: number(HOTSPOT_MIN_SPOTS) })}</p>
            ) : (
              patterns.hotspots.map((hotspot, index) => <HotspotCard key={hotspot.key} hotspot={hotspot} index={index} token={token} />)
            )}
          </section>
          <div className="grid gap-4 md:grid-cols-2">
            <section aria-labelledby="hotspots-weekday-heading" className="flex flex-col gap-3 rounded-2xl bg-paper p-4 ring-1 ring-line">
              <h2 id="hotspots-weekday-heading" className="text-lg font-bold">
                {t("hotspotsWeekdayTitle")}
              </h2>
              <ColumnChart bars={patterns.byWeekday.map((value, day) => ({ key: WEEKDAYS[day], label: t(WEEKDAYS[day]), value }))} formatValue={number} />
            </section>
            <section aria-labelledby="hotspots-types-heading" className="flex flex-col gap-3 rounded-2xl bg-paper p-4 ring-1 ring-line">
              <h2 id="hotspots-types-heading" className="text-lg font-bold">
                {t("hotspotsTypesTitle")}
              </h2>
              <BarList bars={patterns.types.slice(0, 6).map((type) => ({ key: type.type, label: WASTE_TYPE_LABELS[type.type][language], value: type.count }))} formatValue={number} />
            </section>
          </div>
        </>
      )}
    </>
  );
}
