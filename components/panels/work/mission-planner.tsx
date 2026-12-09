"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/nav/icons";
import { spotDetailsHref } from "@/components/responder/spot-card";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { isolateLtr } from "@/lib/i18n/bidi";
import { LEVEL_LABELS, WASTE_TYPE_LABELS, type MessageKey } from "@/lib/i18n/messages";
import type { BriefingStatus, MissionResponse } from "@/lib/mission/briefing";
import { BAGS_IF_UNKNOWN, BAGS_PER_PERSON, MAPS_STOPS_PER_LINK } from "@/lib/mission/plan";
import { ReportApiError } from "@/lib/report/client-api";
import { planMissionRun } from "@/lib/responders/client-api";

/** How long to wait for the phone position before planning without it. */
const LOCATION_TIMEOUT_MS = 8000;

type PlannerState =
  | { readonly kind: "idle" }
  | { readonly kind: "planning" }
  | { readonly kind: "ready"; readonly plan: MissionResponse }
  | { readonly kind: "error"; readonly messageKey: MessageKey };

const BRIEFING_FALLBACK: Readonly<Record<Exclude<BriefingStatus, "ready">, MessageKey>> = {
  budget: "missionBriefingBudget",
  user_limit: "missionBriefingLimit",
  unavailable: "missionBriefingUnavailable",
};

/** The phone's position once, or null when it is refused, slow or unavailable: the plan works without it. */
function currentPosition(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS, maximumAge: 60_000 },
    );
  });
}

function PlanView({ plan }: { readonly plan: MissionResponse }) {
  const { t, language } = useI18n();
  const locale = language === "ar" ? "ar-AE" : "en-AE";
  const number = (value: number) => value.toLocaleString(locale);
  const km = (meters: number) => (meters / 1000).toLocaleString(locale, { maximumFractionDigits: 1 });

  if (plan.stops.length === 0) {
    return <p className="text-sm text-muted">{t("missionEmpty")}</p>;
  }
  return (
    <div className="flex flex-col gap-5">
      {plan.briefing ? (
        <section aria-labelledby="mission-briefing-heading" className="rounded-2xl bg-ink p-4 text-sand">
          <h3 id="mission-briefing-heading" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-warn">
            <Icon name="sparkle" className="h-4 w-4" />
            {t("missionBriefingTitle")}
          </h3>
          <p className="mt-2 text-base leading-relaxed">{plan.briefing.summary[language]}</p>
          <p className="mt-2 text-xs text-sand/75">{t("missionBriefingNote", { model: isolateLtr(plan.briefing.model) })}</p>
        </section>
      ) : (
        <p className="rounded-xl bg-sand-deep p-3 text-sm">{t(BRIEFING_FALLBACK[plan.briefingStatus === "ready" ? "unavailable" : plan.briefingStatus])}</p>
      )}

      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-paper p-3 ring-1 ring-line">
          <dt className="text-sm text-muted">{t("missionBags")}</dt>
          <dd className="text-2xl font-extrabold num">{number(plan.bags)}</dd>
        </div>
        <div className="rounded-xl bg-paper p-3 ring-1 ring-line">
          <dt className="text-sm text-muted">{t("missionCrew")}</dt>
          <dd className="text-2xl font-extrabold num">{number(plan.people)}</dd>
        </div>
      </dl>
      <div className="flex flex-col gap-1 text-sm text-muted">
        <p>{t("missionTotals", { stops: number(plan.stops.length), km: km(plan.totalMeters) })}</p>
        <p>{t("missionCrewNote", { bags: number(BAGS_PER_PERSON) })}</p>
        {plan.hasUnknownAmount && <p>{t("missionUnknownAmount", { bags: number(BAGS_IF_UNKNOWN) })}</p>}
        {plan.leftOut > 0 && <p>{t("missionLeftOut", { count: number(plan.leftOut) })}</p>}
      </div>

      <section aria-labelledby="mission-stops-heading" className="flex flex-col gap-3">
        <h3 id="mission-stops-heading" className="text-lg font-bold">
          {t("missionStopsTitle")}
        </h3>
        <ol role="list" className="flex flex-col gap-3">
          {plan.stops.map((stop, index) => (
            <li key={stop.id} className="flex gap-3 rounded-xl bg-paper p-3 ring-1 ring-line">
              <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink text-sm font-bold text-sand num">
                {number(index + 1)}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="font-semibold">
                  {LEVEL_LABELS[stop.priorityLevel][language]} · {stop.wasteTypes.map((type) => WASTE_TYPE_LABELS[type][language]).join(language === "ar" ? "، " : ", ")}
                </p>
                <p className="text-sm text-muted">
                  {stop.legMeters === null ? t("missionStopFirst") : t("missionStopLeg", { km: km(stop.legMeters) })} · {t("missionStopBags", { count: number(stop.bags) })}
                </p>
                {stop.isHazard && (
                  <p className="flex items-center gap-1.5 text-sm font-bold text-danger">
                    <Icon name="hazard" className="h-4 w-4" />
                    {t("missionHazard")}
                  </p>
                )}
                {stop.note && (
                  <p className="flex items-start gap-1.5 text-sm">
                    <Icon name="sparkle" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                    <span>{stop.note[language]}</span>
                  </p>
                )}
                <Link href={spotDetailsHref(stop.id)} className="link w-fit py-[13px] text-sm font-semibold">
                  {t("missionOpenSpot")}
                </Link>
              </div>
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-2">
          {plan.mapsLinks.map((href, index) => {
            const from = index * MAPS_STOPS_PER_LINK + 1;
            const to = Math.min(plan.stops.length, from + MAPS_STOPS_PER_LINK - 1);
            return (
              <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                <Icon name="navigate" className="h-4 w-4" />
                {from === to ? t("missionOpenMapsOne", { from: number(from) }) : t("missionOpenMaps", { from: number(from), to: number(to) })}
              </a>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="mission-kit-heading" className="flex flex-col gap-2">
        <h3 id="mission-kit-heading" className="text-lg font-bold">
          {t("missionKitTitle")}
        </h3>
        <ul role="list" className="flex flex-col gap-1.5 text-sm">
          {plan.kit.map((item) => (
            <li key={item.en} className="flex items-start gap-2">
              <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0" />
              {item[language]}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="mission-safety-heading" className={`flex flex-col gap-2 rounded-xl p-4 ${plan.hasHazard ? "bg-danger/10 ring-1 ring-danger/40" : "bg-sand-deep"}`}>
        <h3 id="mission-safety-heading" className="flex items-center gap-2 text-lg font-bold">
          <Icon name={plan.hasHazard ? "hazard" : "info"} className="h-5 w-5" />
          {t("missionSafetyTitle")}
        </h3>
        <ol className="list-decimal flex flex-col gap-1.5 ps-5 text-sm">
          {plan.safetySteps.map((step) => (
            <li key={step.en}>{step[language]}</li>
          ))}
        </ol>
        <p className="text-xs text-muted">{t("missionSafetyNote")}</p>
      </section>
    </div>
  );
}

/**
 * "Plan my run": the worker's next clean-up run as an ordered list with bags, crew, kit, fixed
 * safety steps and Google Maps links, plus a short AI briefing when the daily budget allows.
 * Nothing is planned until the worker asks, so opening the page never spends on AI.
 */
export function MissionPlanner({ token }: { readonly token: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<PlannerState>({ kind: "idle" });

  const plan = async () => {
    setState({ kind: "planning" });
    try {
      const start = await currentPosition();
      setState({ kind: "ready", plan: await planMissionRun(token, start) });
    } catch (error) {
      console.warn("Mission plan failed", error);
      setState({ kind: "error", messageKey: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
    }
  };

  return (
    <section aria-labelledby="mission-heading" className="flex flex-col gap-3 rounded-2xl bg-sand-deep/60 p-4 ring-1 ring-line">
      <h2 id="mission-heading" className="flex items-center gap-2 text-xl font-bold">
        <Icon name="navigate" className="h-5 w-5" />
        {t("missionTitle")}
      </h2>
      <p className="text-sm text-muted">{t("missionIntro")}</p>
      <button type="button" onClick={plan} disabled={state.kind === "planning"} aria-busy={state.kind === "planning"} className="btn btn-primary w-fit">
        <Icon name={state.kind === "ready" ? "refresh" : "list"} className="h-4 w-4" />
        {state.kind === "planning" ? t("missionPlanning") : state.kind === "ready" ? t("missionReplan") : t("missionPlan")}
      </button>
      <div aria-live="polite">
        {state.kind === "error" && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {t(state.messageKey)}
          </p>
        )}
        {state.kind === "ready" && <PlanView plan={state.plan} />}
      </div>
    </section>
  );
}
