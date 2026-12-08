"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { AMOUNT_LABELS, LEVEL_LABELS, WASTE_TYPE_LABELS } from "@/lib/i18n/messages";
import { formatAge, formatDistance } from "@/lib/responders/format";
import { directionsUrl, type WorklistEntry } from "@/lib/responders/worklist";
import type { PriorityLevel } from "@/lib/rules/types";

/** Priority uses text plus a shape, never colour alone (spec 13). */
const LEVEL_STYLE: Readonly<Record<PriorityLevel, { readonly mark: string; readonly className: string }>> = {
  critical: { mark: "▲▲", className: "bg-danger text-white" },
  high: { mark: "▲", className: "bg-warn text-ink" },
  medium: { mark: "●", className: "bg-ink/15 text-ink" },
  low: { mark: "○", className: "bg-white text-ink border-2 border-ink/30" },
};

const actionButton =
  "min-h-12 flex-1 rounded-xl px-4 text-base font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-40";

export interface SpotCardProps {
  readonly spot: WorklistEntry;
  readonly distanceM: number | null;
  readonly now: Date;
  readonly isBusy: boolean;
  readonly onClaim: () => void;
  readonly onRelease: () => void;
}

export function SpotCard({ spot, distanceM, now, isBusy, onClaim, onRelease }: SpotCardProps) {
  const { t, language } = useI18n();
  const level = LEVEL_STYLE[spot.priorityLevel];
  const headingId = `spot-${spot.id}`;

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-3 card p-3">
      <div className="flex gap-3">
        {spot.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
          <img src={spot.photoUrl} alt={t("spotPhotoAlt")} className="h-24 w-24 shrink-0 rounded-xl object-cover" loading="lazy" />
        ) : (
          <div aria-hidden="true" className="h-24 w-24 shrink-0 rounded-xl bg-ink/10" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id={headingId} tabIndex={-1} className="flex flex-wrap items-center gap-2 text-lg font-extrabold outline-none">
            <span className={`rounded-full px-3 py-0.5 text-sm font-bold ${level.className}`}>
              <span aria-hidden="true">{level.mark} </span>
              {LEVEL_LABELS[spot.priorityLevel][language]}
            </span>
            <span>{new Intl.ListFormat(language, { type: "unit" }).format(spot.wasteTypes.map((type) => WASTE_TYPE_LABELS[type][language])) || "—"}</span>
          </h2>
          <p className="text-sm">
            {spot.amount && spot.amount !== "none" ? `${AMOUNT_LABELS[spot.amount][language]} · ` : ""}
            {t("reportsCount", { count: spot.reportCount })} · {t("reportedAgo", { time: formatAge(new Date(spot.firstReportedAt), now, language) })}
          </p>
          {distanceM !== null && <p className="text-sm font-semibold">{t("distanceAway", { distance: formatDistance(distanceM, language) })}</p>}
          {spot.isHazard && (
            <p className="w-fit rounded-md bg-danger px-2 py-0.5 text-sm font-bold text-white">
              <span aria-hidden="true">⚠ </span>
              {t("hazardBadge")}
            </p>
          )}
          {spot.isAssignedToMe && (
            <p className="w-fit rounded-md bg-ink px-2 py-0.5 text-sm font-bold text-sand">
              <span aria-hidden="true">★ </span>
              {t("assignedToMe")}
            </p>
          )}
          {spot.status === "claimed" && <p className="text-sm font-semibold">{spot.isClaimedByMe ? t("claimedByMe") : t("claimedByOther")}</p>}
          {spot.status === "pending_review" && <p className="text-sm font-semibold">{t("awaitingReview")}</p>}
        </div>
      </div>
      {spot.voiceNote && (
        <blockquote className="rounded-xl border-s-4 border-ink bg-ink/5 p-3 text-sm">
          <p className="font-semibold">
            <span aria-hidden="true">🎙 </span>
            {t("voiceFromReporter")}
          </p>
          <p className="text-xs">{t("voiceMachineTranslated")}</p>
          {/* Shown in the responder's language when a translation exists; dir="auto" handles any script. */}
          <p dir="auto">{(language === "ar" ? spot.voiceNote.ar : spot.voiceNote.en) ?? spot.voiceNote.original}</p>
        </blockquote>
      )}
      {spot.priorityReasons.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {spot.priorityReasons.map((reason, index) => (
            <li key={`${index}-${reason.code}`} className="rounded-full bg-ink/10 px-2 py-0.5 text-xs font-semibold">
              {reason.text[language]}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <a href={directionsUrl(spot.lat, spot.lng)} target="_blank" rel="noopener noreferrer" className={`${actionButton} flex items-center justify-center border-2 border-ink text-ink`}>
          {t("directions")}
          <span className="sr-only"> ({t("opensNewTab")})</span>
        </a>
        {spot.canClaim && (
          <button type="button" onClick={onClaim} disabled={isBusy} className={`${actionButton} bg-ink text-sand`}>
            {t("claim")}
          </button>
        )}
        {spot.isClaimedByMe && (spot.status === "claimed" || spot.status === "pending_review") && (
          <Link href={`/responder/cleanup/${spot.id}`} className={`${actionButton} flex items-center justify-center bg-leaf text-white`}>
            {spot.status === "claimed" && <span aria-hidden="true">📷 </span>}
            {spot.status === "claimed" ? t("takeAfterPhoto") : t("continueReview")}
          </Link>
        )}
        {spot.canRelease && (
          <button type="button" onClick={onRelease} disabled={isBusy} className={`${actionButton} border-2 border-ink text-ink`}>
            {t("release")}
          </button>
        )}
      </div>
    </article>
  );
}
