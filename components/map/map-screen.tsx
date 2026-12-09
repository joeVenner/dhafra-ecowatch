"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { LEVEL_LABELS, WASTE_TYPE_LABELS, type MessageKey } from "@/lib/i18n/messages";
import { getPublicSpots } from "@/lib/public/client-api";
import { MARKER_STYLES, type MarkerKind } from "@/lib/public/marker";
import { summarise, type PublicSpot } from "@/lib/public/spots";
import { ReportApiError } from "@/lib/report/client-api";
import { SpotMap } from "./spot-map";
import { SampleNote } from "@/components/insights/sample-note";
import { Icon } from "@/components/nav/icons";

type State =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: MessageKey }
  | { readonly kind: "ready"; readonly spots: readonly PublicSpot[] };

const LEGEND: readonly { readonly kind: MarkerKind; readonly label: MessageKey }[] = [
  { kind: "critical", label: "legendCritical" },
  { kind: "high", label: "legendHigh" },
  { kind: "medium", label: "legendMedium" },
  { kind: "low", label: "legendLow" },
  { kind: "in_progress", label: "legendInProgress" },
  { kind: "cleaned", label: "legendCleaned" },
];

/** US-7 public map: rounded spots, headline counts, legend and a text list. */
export function MapScreen() {
  const { t, language } = useI18n();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let isCancelled = false;
    getPublicSpots()
      .then((spots) => !isCancelled && setState({ kind: "ready", spots }))
      .catch((error: unknown) => {
        if (!isCancelled) {
          setState({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
        }
      });
    return () => {
      isCancelled = true;
    };
  }, []);

  const statusLabel = useCallback(
    (spot: PublicSpot) => (spot.status === "cleaned" ? t("statusCleaned") : spot.status === "open" ? t("statusOpen") : t("statusInProgress")),
    [t],
  );

  const summary = state.kind === "ready" ? summarise(state.spots) : null;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <h1 className="text-3xl font-extrabold">{t("mapTitle")}</h1>
      <p className="text-base">
        {t("mapIntro")}
        {state.kind === "ready" && (
          <>
            {" "}
            <SampleNote count={state.spots.filter((spot) => spot.isSample).length} />
          </>
        )}
      </p>

      {state.kind === "loading" && <p role="status">{t("loading")}</p>}
      {state.kind === "error" && (
        <p role="alert" className="text-lg font-semibold">
          {t(state.message)}
        </p>
      )}

      {summary && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              ["statusOpen", summary.open],
              ["statusInProgress", summary.inProgress],
              ["statusCleaned", summary.cleaned],
              ["totalReports", summary.reports],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="card p-3">
              <dt className="text-sm font-semibold">{t(label)}</dt>
              <dd className="text-3xl font-extrabold">{value.toLocaleString(language === "ar" ? "ar-AE" : "en-AE")}</dd>
            </div>
          ))}
        </dl>
      )}

      {state.kind === "ready" && (
        <>
          <SpotMap spots={state.spots} statusLabel={statusLabel} />
          <section aria-labelledby="legend-heading">
            <h2 id="legend-heading" className="mb-2 text-lg font-bold">
              {t("legendTitle")}
            </h2>
            <ul className="flex flex-wrap gap-3">
              {LEGEND.map(({ kind, label }) => {
                const style = MARKER_STYLES[kind];
                return (
                  <li key={kind} className="flex items-center gap-2 text-sm font-semibold">
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-line-strong text-sm font-semibold"
                      style={{ background: style.background, color: style.foreground }}
                    >
                      {"text" in style.mark ? style.mark.text : <Icon name={style.mark.icon} className="h-4 w-4" />}
                    </span>
                    {t(label)}
                  </li>
                );
              })}
            </ul>
          </section>
          <details className="card p-3">
            <summary className="min-h-11 cursor-pointer content-center text-base font-semibold">{t("spotsList", { count: state.spots.length })}</summary>
            {state.spots.length === 0 ? (
              <p className="mt-2">{t("mapEmpty")}</p>
            ) : (
              <ul className="mt-2 flex flex-col divide-y divide-ink/20">
                {state.spots.map((spot, index) => (
                  <li key={`${index}-${spot.lat}-${spot.lng}`} className="py-2 text-sm">
                    <span className="font-bold">{statusLabel(spot)}</span> · {LEVEL_LABELS[spot.priorityLevel][language]} ·{" "}
                    {new Intl.ListFormat(language, { type: "unit" }).format(spot.wasteTypes.map((type) => WASTE_TYPE_LABELS[type][language]))} ·{" "}
                    <span dir="ltr">
                      {spot.lat.toFixed(3)}, {spot.lng.toFixed(3)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </details>
        </>
      )}
      <footer className="flex flex-wrap gap-6 pb-4">
        <Link href="/insights" className="link inline-flex min-h-11 items-center">
          {t("insightsLink")}
        </Link>
      </footer>
    </div>
  );
}
