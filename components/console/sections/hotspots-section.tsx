"use client";

import { useEffect, useRef, useState } from "react";
import { BarList, ColumnChart } from "@/components/insights/bar-list";
import { Icon } from "@/components/nav/icons";
import { HOTSPOT_MIN_SPOTS, type Hotspot, type Patterns } from "@/lib/hotspots/patterns";
import type { PreventionResponse } from "@/lib/hotspots/prevention";
import { isolateLtr } from "@/lib/i18n/bidi";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { WASTE_TYPE_LABELS, WEEKDAY_KEYS as WEEKDAYS, type MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { draftPrevention, getHotspots } from "@/lib/responders/client-api";
import { SampleNote } from "@/components/insights/sample-note";
import { InfoTip } from "@/components/ui/info-tip";
import { PageHeading } from "../page-heading";
import { useStaff } from "../console-shell";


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

type CopyState = "idle" | "copied" | "failed";

/** Copies one draft text; the result is announced from a status line outside the button. */
function CopyButton({ text, label }: { readonly text: string; readonly label: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
    }
  }, []);
  const copy = async () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
    }
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
      timer.current = window.setTimeout(() => setState("idle"), 2000);
    } catch (error) {
      // Clipboard blocked (permissions, insecure page): the text stays on screen to select.
      console.warn("Copy failed", error);
      setState("failed");
    }
  };
  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={copy} aria-label={label} className="btn btn-quiet btn-sm">
        <Icon name={state === "copied" ? "check" : "copy"} className="h-4 w-4" />
        {state === "copied" ? t("hotspotCopied") : t("hotspotCopy")}
      </button>
      <span role="status" className={state === "failed" ? "text-xs font-semibold text-danger" : "sr-only"}>
        {state === "copied" ? t("hotspotCopied") : state === "failed" ? t("hotspotCopyFailed") : ""}
      </span>
    </div>
  );
}

const DRAFT_LANGUAGES = [
  { code: "ar", name: "languageArabic", dir: "rtl" },
  { code: "en", name: "languageEnglish", dir: "ltr" },
] as const;

/** A draft in both languages: signs for visitors are needed in Arabic and English whatever the UI language. */
function DraftText({ label, text }: { readonly label: MessageKey; readonly text: { readonly en: string; readonly ar: string } }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-paper p-3 ring-1 ring-line">
      <h5 className="text-sm font-bold">{t(label)}</h5>
      {DRAFT_LANGUAGES.map((language) => (
        <div key={language.code} className="flex items-start justify-between gap-3 border-t border-line pt-2 first-of-type:border-0 first-of-type:pt-0">
          <p lang={language.code} dir={language.dir} className="flex-1 whitespace-pre-line text-[15px]">
            {text[language.code]}
          </p>
          <CopyButton text={text[language.code]} label={t("hotspotCopyLabel", { what: t(label), language: t(language.name) })} />
        </div>
      ))}
    </div>
  );
}

function HotspotCard({ hotspot, index, token }: { readonly hotspot: Hotspot; readonly index: number; readonly token: string }) {
  const { t, language } = useI18n();
  const number = useNumber();
  const [draft, setDraft] = useState<DraftState>({ kind: "idle" });
  const resultRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const isDrafting = draft.kind === "drafting";
  // UAE time, like the weekday counts, whatever the browser's time zone.
  const date = (iso: string) => new Date(iso).toLocaleDateString(language === "ar" ? "ar-AE" : "en-AE", { day: "numeric", month: "short", timeZone: "Asia/Dubai" });
  const headingId = `hotspot-${index}`;

  useEffect(() => {
    // Land keyboard and screen-reader users on the draft heading, or on the message instead.
    if (draft.kind === "done") {
      (resultRef.current ?? errorRef.current)?.focus();
    } else if (draft.kind === "error") {
      errorRef.current?.focus();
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
      // 404: the hotspot changed since the list loaded (new spots move its members).
      const messageKey: MessageKey = error instanceof ReportApiError ? (error.status === 404 ? "hotspotChanged" : error.messageKey) : "errorGeneric";
      setDraft({ kind: "error", messageKey });
    }
  };

  const facts: readonly { readonly label: MessageKey; readonly value: string }[] = [
    { label: "hotspotSpots", value: number(hotspot.spots) },
    { label: "hotspotReports", value: number(hotspot.reports) },
    { label: "hotspotOpen", value: number(hotspot.open) },
    { label: "hotspotCameBack", value: number(hotspot.cameBack) },
    { label: "hotspotHighRisk", value: number(hotspot.highRisk) },
    // With a count beside it: 2 of 7 days are the weekend, so a share alone on 5 spots overstates.
    { label: "hotspotWeekend", value: t("hotspotWeekendValue", { share: number(hotspot.weekendShare), count: number(hotspot.weekendSpots), total: number(hotspot.spots) }) },
  ];

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-4 rounded-2xl bg-paper p-4 shadow-soft ring-1 ring-line">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h3 id={headingId} className="text-lg font-bold">
            {t("hotspotTitle", { n: number(index + 1), lat: isolateLtr(hotspot.centre.lat.toFixed(3)), lng: isolateLtr(hotspot.centre.lng.toFixed(3)) })}
          </h3>
          {hotspot.samples > 0 && <InfoTip label={t("sampleDataLabel")} text={t("hotspotSamples", { count: number(hotspot.samples) })} align="end" />}
        </div>
        <p className="text-sm text-muted">
          {/* Locations are rounded to about 110 m, so nothing finer than 100 m is meaningful. */}
          {t("hotspotSpread", { m: number(Math.max(100, Math.round(hotspot.radiusMeters / 100) * 100)) })} · {t("hotspotSeen", { first: date(hotspot.firstSeen), last: date(hotspot.lastSeen) })}
        </p>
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
      <p role="status" className="sr-only">
        {isDrafting ? t("hotspotDrafting") : ""}
      </p>
      <div>
        {draft.kind === "error" && (
          <p ref={errorRef} tabIndex={-1} role="alert" className="text-sm font-semibold text-danger outline-none focus-visible:ring-2 focus-visible:ring-focus">
            {t(draft.messageKey)}
          </p>
        )}
        {draft.kind === "done" &&
          (draft.response.draft ? (
            <section aria-labelledby={`${headingId}-draft`} className="flex flex-col gap-3 rounded-2xl bg-ink p-4 text-sand">
              <h4 ref={resultRef} tabIndex={-1} id={`${headingId}-draft`} className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-warn outline-none focus-visible:ring-2 focus-visible:ring-focus">
                <Icon name="sparkle" className="h-4 w-4" />
                {t("hotspotDraftTitle")}
              </h4>
              <div className="flex flex-col gap-2 text-ink">
                <DraftText label="hotspotSign" text={draft.response.draft.sign} />
                <DraftText label="hotspotPost" text={draft.response.draft.post} />
              </div>
              <p className="text-sm text-sand/85">
                <span className="font-semibold">{t("hotspotWhy")}:</span> {draft.response.draft.why[language]}
              </p>
              <p className="text-xs text-sand/75">{t("hotspotDraftNote", { model: isolateLtr(draft.response.draft.model) })}</p>
            </section>
          ) : (
            <p ref={errorRef} tabIndex={-1} className="rounded-xl bg-sand-deep p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-focus">{t(DRAFT_FALLBACK[draft.response.status === "ready" ? "unavailable" : draft.response.status])}</p>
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
          <p className="text-sm text-muted">
            {t("hotspotsBasis", { spots: number(patterns.spots) })} <SampleNote count={patterns.samples} />
          </p>
          <section aria-labelledby="hotspots-list-heading" className="flex flex-col gap-4">
            <h2 id="hotspots-list-heading" className="sr-only">
              {t("hotspotsListHeading")}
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
