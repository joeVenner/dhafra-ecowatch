"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { BarList, ColumnChart } from "@/components/insights/bar-list";
import { Icon } from "@/components/nav/icons";
import type { AskIntent } from "@/lib/ai/schemas";
import { ASK_QUESTION_MAX, type AskAnswer, type AskResponse } from "@/lib/ask/answer";
import { isolateLtr } from "@/lib/i18n/bidi";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { LOW_MEDIUM_HIGH_LABELS, WASTE_TYPE_LABELS, WEEKDAY_KEYS as WEEKDAYS, type MessageKey } from "@/lib/i18n/messages";
import { HOTSPOT_MIN_SPOTS } from "@/lib/hotspots/patterns";
import { ReportApiError } from "@/lib/report/client-api";
import { askTheData } from "@/lib/responders/client-api";
import { InfoTip } from "@/components/ui/info-tip";

const INTENT_LABELS: Readonly<Record<Exclude<AskIntent, "unsupported">, MessageKey>> = {
  spots_reported: "askIntentSpotsReported",
  spots_cleaned: "askIntentSpotsCleaned",
  spots_open: "askIntentSpotsOpen",
  waste_mix: "askIntentWasteMix",
  busiest_days: "askIntentBusiestDays",
  hotspots: "askIntentHotspots",
};

const FALLBACK: Readonly<Record<Exclude<AskResponse["status"], "ready">, MessageKey>> = {
  budget: "askBudget",
  user_limit: "askLimit",
  unavailable: "askUnavailable",
};

const EXAMPLES: readonly MessageKey[] = ["askExample1", "askExample2", "askExample3", "askExample4", "askExample5"];

type AskResult = { readonly kind: "done"; readonly response: AskResponse } | { readonly kind: "error"; readonly messageKey: MessageKey };

/** While asking, the last result stays on screen (dimmed), so the page does not jump. */
type AskState = { readonly kind: "idle" } | { readonly kind: "asking"; readonly previous: AskResult | null } | AskResult;

/** The answer, written entirely by the app from counted numbers. */
function AnswerView({ answer, model, canOpenHotspots }: { readonly answer: AskAnswer; readonly model: string | null; readonly canOpenHotspots: boolean }) {
  const { t, language } = useI18n();
  const number = (value: number) => value.toLocaleString(language === "ar" ? "ar-AE" : "en-AE", { maximumFractionDigits: 1 });
  const { query } = answer;

  if (query.intent === "unsupported") {
    return <p className="rounded-xl bg-sand-deep p-3 text-sm">{t("askUnsupported")}</p>;
  }

  const chips = [
    t(INTENT_LABELS[query.intent]),
    ...(query.intent === "spots_open" || query.intent === "hotspots"
      ? []
      : [query.periodDays === null ? t("askPeriodAll") : query.periodDays === 1 ? t("askPeriodOneDay") : t("askPeriodDays", { days: number(query.periodDays) })]),
    ...(query.wasteType ? [WASTE_TYPE_LABELS[query.wasteType][language]] : []),
    ...(query.animalRisk ? [t("askFilterRisk", { risk: LOW_MEDIUM_HIGH_LABELS[query.animalRisk][language] })] : []),
  ];
  // Beside the number, or above the chart: next to the figures it qualifies.
  const sampleTip = answer.samples > 0 ? <InfoTip label={t("sampleDataLabel")} text={t("askSamples", { count: number(answer.samples) })} /> : null;
  const isCount = query.intent === "spots_reported" || query.intent === "spots_cleaned" || query.intent === "spots_open" || query.intent === "hotspots";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <span className="font-semibold">{t("askUnderstood")}:</span>
        <ul role="list" className="flex flex-wrap gap-1.5">
          {chips.map((chip, index) => (
            <li key={`${index}-${chip}`} className="chip bg-sand-deep text-ink">
              {chip}
            </li>
          ))}
        </ul>
      </div>
      {isCount && (
        <p className="flex items-baseline gap-3">
          <span className="text-5xl font-extrabold num">{number(query.intent === "hotspots" ? answer.hotspots : answer.count)}</span>
          {/* The chip above already names it for screen readers. */}
          <span aria-hidden="true" className="text-lg font-semibold">
            {t(INTENT_LABELS[query.intent])}
          </span>
          {sampleTip}
        </p>
      )}
      {query.intent === "spots_cleaned" && answer.medianDaysToClean !== null && <p className="text-sm">{t("askMedianDays", { days: number(answer.medianDaysToClean) })}</p>}
      {query.intent === "spots_open" && answer.oldestOpenDays !== null && (
        <p className="text-sm">{answer.oldestOpenDays === 0 ? t("askOldestToday") : t("askOldestDays", { days: number(answer.oldestOpenDays) })}</p>
      )}
      {query.intent === "hotspots" && (
        <p className="flex flex-wrap items-center gap-3 text-sm">
          {t("askHotspotsNote", { min: number(HOTSPOT_MIN_SPOTS) })}
          {canOpenHotspots && (
            <Link href="/console/hotspots" className="link py-[13px] font-semibold">
              {t("askOpenHotspots")}
            </Link>
          )}
        </p>
      )}
      {!isCount && sampleTip && <div className="flex justify-end">{sampleTip}</div>}
      {query.intent === "waste_mix" && (
        <BarList bars={answer.types.map((type) => ({ key: type.type, label: WASTE_TYPE_LABELS[type.type][language], value: type.count }))} formatValue={number} />
      )}
      {query.intent === "busiest_days" && (
        <ColumnChart bars={answer.byWeekday.map((value, day) => ({ key: WEEKDAYS[day], label: t(WEEKDAYS[day]), value }))} formatValue={number} />
      )}
      {answer.isTruncated && <p className="text-sm font-semibold">{t("askTruncated", { count: number(answer.basisSpots) })}</p>}
      {model && <p className="text-xs text-muted">{t("askFootnote", { model: isolateLtr(model) })}</p>}
    </div>
  );
}

/**
 * "Ask the data": a typed question becomes one fixed, counted query. The AI never writes the
 * numbers or the words shown, and nothing is asked until staff press Ask.
 */
export function AskPanel({ token, canOpenHotspots }: { readonly token: string; readonly canOpenHotspots: boolean }) {
  const { t } = useI18n();
  const [question, setQuestion] = useState("");
  const [state, setState] = useState<AskState>({ kind: "idle" });
  const resultRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  const isAsking = state.kind === "asking";
  const shown: AskResult | null = state.kind === "asking" ? state.previous : state.kind === "idle" ? null : state;

  // Land keyboard and screen-reader users on the answer.
  useEffect(() => {
    if (state.kind === "done" || state.kind === "error") {
      resultRef.current?.focus();
    }
  }, [state.kind]);

  const ask = async (text: string) => {
    const trimmed = text.trim();
    if (isAsking || trimmed.length < 3) {
      return;
    }
    setState({ kind: "asking", previous: state.kind === "done" || state.kind === "error" ? state : null });
    try {
      setState({ kind: "done", response: await askTheData(token, trimmed) });
    } catch (error) {
      console.warn("Ask failed", error);
      setState({ kind: "error", messageKey: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void ask(question);
  };

  return (
    <section aria-labelledby="ask-heading" className="flex flex-col gap-4 rounded-2xl bg-ink p-5 text-sand">
      <div className="flex flex-col gap-1">
        <h2 id="ask-heading" className="flex items-center gap-2 text-xl font-bold">
          <Icon name="sparkle" className="h-5 w-5 text-warn" />
          {t("askTitle")}
        </h2>
        <p className="text-sm text-sand/85">{t("askIntro")}</p>
      </div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <label htmlFor={inputId} className="text-sm font-semibold">
          {t("askLabel")}
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id={inputId}
            type="text"
            dir="auto"
            autoComplete="off"
            maxLength={ASK_QUESTION_MAX}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            className="field min-w-0 flex-1 text-ink focus-visible:outline-sand"
          />
          {/* aria-disabled keeps the button focusable while counting; the click is ignored instead. */}
          {/* Sand focus outline: the blue ring is under 3:1 on the ink band. */}
          <button type="submit" aria-disabled={isAsking || question.trim().length < 3} className="btn bg-warn text-ink focus-visible:outline-sand">
            {isAsking ? t("askBusy") : t("askButton")}
          </button>
        </div>
      </form>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-semibold">{t("askExamplesLabel")}:</p>
        <ul role="list" className="flex flex-wrap gap-2">
          {EXAMPLES.map((key) => (
            <li key={key}>
              <button
                type="button"
                aria-disabled={isAsking}
                onClick={() => {
                  if (isAsking) {
                    return;
                  }
                  setQuestion(t(key));
                  void ask(t(key));
                }}
                className="btn btn-sm bg-sand/10 text-sand ring-1 ring-sand/30 hover:bg-sand/20 focus-visible:outline-sand"
              >
                {t(key)}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p role="status" className="sr-only">
        {isAsking ? t("askBusy") : ""}
      </p>
      {/* Focus lands here with the answer; its name says what it is. */}
      <div
        ref={resultRef}
        tabIndex={-1}
        aria-label={t("askTitle")}
        aria-busy={isAsking}
        className={`rounded-xl bg-paper p-4 text-ink outline-none transition-opacity focus-visible:ring-2 focus-visible:ring-sand empty:hidden ${isAsking ? "opacity-50" : ""}`}
      >
        {shown?.kind === "error" && <p className="text-sm font-semibold text-danger">{t(shown.messageKey)}</p>}
        {shown?.kind === "done" &&
          (shown.response.answer ? (
            <AnswerView answer={shown.response.answer} model={shown.response.model} canOpenHotspots={canOpenHotspots} />
          ) : (
            <p className="text-sm">{t(FALLBACK[shown.response.status === "ready" ? "unavailable" : shown.response.status])}</p>
          ))}
      </div>
    </section>
  );
}
