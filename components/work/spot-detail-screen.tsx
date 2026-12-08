"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/nav/icons";
import { PhotoWithBoxes } from "@/components/report/photo-with-boxes";
import { PriorityBadge } from "@/components/ui/priority-badge";
import { AiDescription } from "@/components/work/ai-description";
import { DirectionsPanel } from "@/components/work/directions-panel";
import { useLocation } from "@/lib/camera/use-location";
import { useI18n } from "@/lib/i18n/i18n-provider";
import {
  AMOUNT_LABELS,
  SPOT_STATUS_LABELS,
  WASTE_TYPE_LABELS,
  type Language,
  type MessageKey,
} from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { getSpotDetail, setClaim } from "@/lib/responders/client-api";
import { formatAge } from "@/lib/responders/format";
import type { CleanupVerdict } from "@/lib/rules/types";
import { getAccessToken } from "@/lib/supabase/browser";
import type {
  SpotCleanup,
  SpotDetail,
  SpotReport,
  TimelineEvent,
} from "@/lib/work/spot-detail";

/** Reload before the 15-minute signed photo links expire. */
const AUTO_REFRESH_MS = 10 * 60 * 1000;

const VERDICT: Readonly<
  Record<
    CleanupVerdict,
    { readonly icon: IconName; readonly label: MessageKey }
  >
> = {
  cleaned: { icon: "check", label: "verdictCleaned" },
  partial: { icon: "half", label: "verdictPartial" },
  not_cleaned: { icon: "close", label: "verdictNotCleaned" },
};

type State =
  | { readonly kind: "loading" }
  | { readonly kind: "not_found" }
  | { readonly kind: "error"; readonly message: MessageKey }
  | {
      readonly kind: "ready";
      readonly detail: SpotDetail;
      readonly loadedAt: Date;
    };

function formatDateTime(iso: string, language: Language): string {
  return new Intl.DateTimeFormat(language === "ar" ? "ar-AE" : "en-AE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

function wasteTitle(
  types: readonly (keyof typeof WASTE_TYPE_LABELS)[],
  language: Language,
): string {
  return (
    new Intl.ListFormat(language, { type: "unit" }).format(
      types.map((type) => WASTE_TYPE_LABELS[type][language]),
    ) || "—"
  );
}

/** The selected report's photo, with the AI's numbered boxes when it drew any. */
function ReportPhoto({ report }: { readonly report: SpotReport }) {
  const { t } = useI18n();
  if (!report.photoUrl) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-sand-deep text-muted">
        <Icon name="image" className="h-10 w-10" />
      </div>
    );
  }
  return (
    <PhotoWithBoxes
      src={report.photoUrl}
      boxes={report.ai?.boxes ?? []}
      alt={t("spotPhotoAlt")}
    />
  );
}

/** Every recent report as a row; picking one shows its photo and AI description above. */
function ReportPicker({
  reports,
  selectedId,
  onSelect,
  now,
}: {
  readonly reports: readonly SpotReport[];
  readonly selectedId: string;
  readonly onSelect: (reportId: string) => void;
  readonly now: Date;
}) {
  const { t, language } = useI18n();
  return (
    <ul className="flex flex-col gap-2">
      {reports.map((report, index) => {
        const isSelected = report.id === selectedId;
        return (
          <li key={report.id}>
            <button
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(report.id)}
              className={`flex w-full items-center gap-3 rounded-xl border p-2 text-start transition-colors focus-visible:outline-3 focus-visible:outline-focus ${
                isSelected
                  ? "border-ink bg-paper shadow-soft"
                  : "border-line bg-paper/60 hover:border-line-strong"
              }`}
            >
              {report.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
                <img
                  src={report.photoUrl}
                  alt=""
                  className="h-14 w-14 shrink-0 rounded-lg object-cover"
                  loading="lazy"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="h-14 w-14 shrink-0 rounded-lg bg-sand-deep"
                />
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="sr-only">
                  {t("showPhoto", { n: index + 1 })}:{" "}
                </span>
                <span className="truncate font-semibold">
                  {report.ai ? report.ai.title[language] : t("aiNoDescription")}
                </span>
                <span className="text-sm text-muted">
                  {t("reportPhotoTaken", {
                    time: formatAge(new Date(report.capturedAt), now, language),
                  })}{" "}
                  ·{" "}
                  {t("gpsAccuracy", {
                    meters: Math.round(report.gpsAccuracyM),
                  })}
                </span>
              </span>
              {report.voiceNote && (
                <Icon name="mic" className="h-4 w-4 shrink-0 text-muted" />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function CleanupList({
  cleanups,
}: {
  readonly cleanups: readonly SpotCleanup[];
}) {
  const { t, language } = useI18n();
  return (
    <section
      aria-labelledby="cleanups-heading"
      className="card flex flex-col gap-3 p-4"
    >
      <h2 id="cleanups-heading" className="text-lg font-bold">
        {t("cleanupsTitle")}
      </h2>
      <ul className="flex flex-col gap-3">
        {cleanups.map((cleanup) => (
          <li key={cleanup.id} className="flex gap-3">
            {cleanup.afterPhotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
              <img
                src={cleanup.afterPhotoUrl}
                alt={t("cleanupAfterPhotoAlt")}
                className="h-16 w-16 shrink-0 rounded-lg object-cover"
                loading="lazy"
              />
            ) : null}
            <div className="flex min-w-0 flex-col gap-0.5 text-sm">
              <p className="text-xs text-muted num">
                {formatDateTime(cleanup.createdAt, language)}
              </p>
              {cleanup.aiVerdict && (
                <p className="flex items-center gap-1.5 font-semibold">
                  <Icon
                    name={VERDICT[cleanup.aiVerdict].icon}
                    className="h-4 w-4"
                  />
                  {t("cleanupAiVerdict", {
                    verdict: t(VERDICT[cleanup.aiVerdict].label),
                  })}
                </p>
              )}
              {cleanup.humanVerdict && (
                <p>
                  {t(
                    cleanup.humanVerdict === "confirmed"
                      ? "cleanupHumanConfirmed"
                      : "cleanupHumanDisagreed",
                  )}
                </p>
              )}
              {(cleanup.kgRemoved !== null || cleanup.bagsFilled !== null) && (
                <p className="text-muted">
                  {[
                    cleanup.kgRemoved !== null
                      ? t("cleanupKg", { kg: cleanup.kgRemoved })
                      : null,
                    cleanup.bagsFilled !== null
                      ? t("cleanupBags", { bags: cleanup.bagsFilled })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function StatusHistory({
  events,
}: {
  readonly events: readonly TimelineEvent[];
}) {
  const { t, language } = useI18n();
  return (
    <section
      aria-labelledby="history-heading"
      className="card flex flex-col gap-3 p-4"
    >
      <h2
        id="history-heading"
        className="flex items-center gap-2 text-lg font-bold"
      >
        <Icon name="clock" className="h-5 w-5" />
        {t("historyTitle")}
      </h2>
      <ol className="flex flex-col">
        {events.map((event, index) => (
          <li
            key={`${event.at}-${index}`}
            className="relative flex flex-col gap-0.5 border-s-2 border-line pb-3 ps-4 last:pb-0"
          >
            <span
              aria-hidden="true"
              className="absolute -start-[5px] top-1.5 h-2 w-2 rounded-full bg-ink"
            />
            <span className="text-sm font-semibold">
              {event.fromStatus === null || event.toStatus === null
                ? t("historyFirstReport")
                : t("historyMovedTo", {
                    status: SPOT_STATUS_LABELS[event.toStatus][language],
                  })}
            </span>
            <span className="text-xs text-muted num">
              {formatDateTime(event.at, language)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * One spot in full for workers: photos with the AI's boxes and description per report, what
 * the reporter confirmed, how to get there, clean-up attempts and history, and the actions.
 */
export function SpotDetailScreen() {
  const { t, language } = useI18n();
  const params = useParams<{ spotId: string }>();
  const spotId = params.spotId;
  const location = useLocation();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [actionError, setActionError] = useState<MessageKey | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const requestIdRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    try {
      const detail = await getSpotDetail(await getAccessToken(), spotId);
      if (requestId === requestIdRef.current) {
        setState({ kind: "ready", detail, loadedAt: new Date() });
      }
    } catch (error) {
      if (requestId !== requestIdRef.current) {
        return;
      }
      if (error instanceof ReportApiError && error.status === 404) {
        setState({ kind: "not_found" });
        return;
      }
      setState((previous) =>
        previous.kind === "ready"
          ? previous
          : {
              kind: "error",
              message:
                error instanceof ReportApiError
                  ? error.messageKey
                  : "errorGeneric",
            },
      );
    }
  }, [spotId]);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const interval = window.setInterval(() => void load(), AUTO_REFRESH_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, [load]);

  const act = async (action: "claim" | "release") => {
    if (isBusy) {
      return;
    }
    setIsBusy(true);
    setActionError(null);
    try {
      await setClaim(await getAccessToken(), spotId, action);
      setAnnouncement(action === "claim" ? t("claimedByMe") : t("released"));
    } catch (error) {
      setActionError(
        error instanceof ReportApiError ? error.messageKey : "errorGeneric",
      );
    } finally {
      await load();
      setIsBusy(false);
    }
  };

  const backLink = (
    <Link href="/console/work" className="btn btn-quiet btn-sm w-fit">
      <Icon name="back" className="h-4 w-4" />
      {t("spotDetailBack")}
    </Link>
  );

  if (state.kind === "loading") {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {backLink}
        <p role="status" className="sr-only">
          {t("loading")}
        </p>
        <div className="h-10 w-2/3 animate-pulse rounded-lg bg-ink/[0.06]" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="aspect-[4/3] animate-pulse rounded-2xl bg-ink/[0.06]" />
          <div className="h-72 animate-pulse rounded-2xl bg-ink/[0.06]" />
        </div>
      </div>
    );
  }
  if (state.kind === "not_found" || state.kind === "error") {
    return (
      <div className="flex flex-col gap-4">
        {backLink}
        <p role="alert" className="text-lg font-semibold">
          {state.kind === "not_found" ? t("spotNotFound") : t(state.message)}
        </p>
      </div>
    );
  }

  const { detail, loadedAt } = state;
  const { spot, reports } = detail;
  const selectedReport =
    reports.find((report) => report.id === selectedReportId) ??
    reports[0] ??
    null;
  const headline =
    reports[0]?.ai?.title[language] ?? wasteTitle(spot.wasteTypes, language);
  const canTakePhoto =
    spot.isClaimedByMe &&
    (spot.status === "claimed" || spot.status === "pending_review");
  const hasActionBar =
    spot.canClaim ||
    spot.canRelease ||
    canTakePhoto ||
    spot.status === "claimed" ||
    spot.status === "pending_review" ||
    actionError !== null;

  return (
    <article
      aria-labelledby="spot-detail-heading"
      className={`flex flex-col gap-6 lg:pb-0 ${hasActionBar ? "pb-40" : ""}`}
    >
      {backLink}
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <PriorityBadge level={spot.priorityLevel} />
          <span className="chip bg-ink/[0.06] font-medium">
            {SPOT_STATUS_LABELS[spot.status][language]}
          </span>
          {spot.isHazard && (
            <span className="chip bg-danger text-white">
              <Icon name="hazard" className="h-3.5 w-3.5" />
              {t("hazardBadge")}
            </span>
          )}
          {spot.isAssignedToMe && (
            <span className="chip bg-ink text-sand">
              <Icon name="star" className="h-3.5 w-3.5" />
              {t("assignedToMe")}
            </span>
          )}
          {spot.isSample && (
            <span className="chip bg-warn/20 text-ink ring-1 ring-inset ring-warn">
              {t("sampleSpotBadge")}
            </span>
          )}
        </div>
        <h1
          id="spot-detail-heading"
          className="text-3xl font-extrabold leading-tight"
        >
          {headline}
        </h1>
        <p className="text-muted">
          {wasteTitle(spot.wasteTypes, language)}
          {spot.amount && spot.amount !== "none"
            ? ` · ${AMOUNT_LABELS[spot.amount][language]}`
            : ""}{" "}
          · {t("reportsCount", { count: spot.reportCount })} ·{" "}
          {t("reportedAgo", {
            time: formatAge(new Date(spot.firstReportedAt), loadedAt, language),
          })}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <div className="flex flex-col gap-6">
          {selectedReport && <ReportPhoto report={selectedReport} />}
          {selectedReport && <AiDescription report={selectedReport} />}
          {reports.length > 1 && (
            <section
              aria-labelledby="reports-heading"
              className="flex flex-col gap-3"
            >
              <h2 id="reports-heading" className="text-lg font-bold">
                {t("spotReportsTitle")}{" "}
                <span className="text-muted num">({reports.length})</span>
              </h2>
              <ReportPicker
                reports={reports}
                selectedId={selectedReport?.id ?? ""}
                onSelect={setSelectedReportId}
                now={loadedAt}
              />
              {detail.hasMoreReports && (
                <p className="text-sm text-muted">{t("spotMoreReports")}</p>
              )}
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-20">
          {/* On phones the actions stay at the bottom of the screen; on wide screens they head this column. */}
          {hasActionBar && (
            <section
              aria-label={t("spotActionsLabel")}
              className="fixed inset-x-0 bottom-0 z-20 md:start-60 flex flex-col gap-2 border-t border-line bg-paper/95 p-3 shadow-lift backdrop-blur lg:static lg:rounded-2xl lg:border lg:p-4 lg:shadow-soft"
            >
              {spot.status === "claimed" && (
                <p className="text-sm font-semibold">
                  {spot.isClaimedByMe ? t("claimedByMe") : t("claimedByOther")}
                </p>
              )}
              {spot.status === "pending_review" && (
                <p className="text-sm font-semibold">{t("awaitingReview")}</p>
              )}
              {actionError && (
                <p role="alert" className="text-sm font-semibold text-danger">
                  {t(actionError)}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {spot.canClaim && (
                  <button
                    type="button"
                    onClick={() => void act("claim")}
                    disabled={isBusy}
                    className="btn btn-primary flex-1"
                  >
                    {t("claim")}
                  </button>
                )}
                {canTakePhoto && (
                  <Link
                    href={`/responder/cleanup/${spot.id}`}
                    className="btn btn-accent flex-1"
                  >
                    {spot.status === "claimed" && (
                      <Icon name="camera" className="h-4 w-4" />
                    )}
                    {spot.status === "claimed"
                      ? t("takeAfterPhoto")
                      : t("continueReview")}
                  </Link>
                )}
                {spot.canRelease && (
                  <button
                    type="button"
                    onClick={() => void act("release")}
                    disabled={isBusy}
                    className="btn btn-secondary flex-1"
                  >
                    {t("release")}
                  </button>
                )}
              </div>
            </section>
          )}
          <p aria-live="polite" className="sr-only">
            {announcement}
          </p>
          <DirectionsPanel spot={spot} location={location} />
          {spot.priorityReasons.length > 0 && (
            <section
              aria-labelledby="reasons-heading"
              className="card flex flex-col gap-2 p-4"
            >
              <h2 id="reasons-heading" className="text-lg font-bold">
                {t("priority")}
              </h2>
              <ul className="flex flex-wrap gap-1.5">
                {spot.priorityReasons.map((reason, index) => (
                  <li
                    key={`${index}-${reason.code}`}
                    className="chip bg-ink/[0.06] font-medium"
                  >
                    {reason.text[language]}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {detail.cleanups.length > 0 && (
            <CleanupList cleanups={detail.cleanups} />
          )}
          {detail.timeline.length > 0 && (
            <StatusHistory events={detail.timeline} />
          )}
        </aside>
      </div>
    </article>
  );
}
