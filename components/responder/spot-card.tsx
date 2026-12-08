"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { AMOUNT_LABELS, WASTE_TYPE_LABELS } from "@/lib/i18n/messages";
import { formatAge, formatDistance } from "@/lib/responders/format";
import { directionsUrl, type WorklistEntry } from "@/lib/responders/worklist";
import { Icon } from "@/components/nav/icons";
import { PriorityBadge } from "@/components/ui/priority-badge";

const actionButton = "btn btn-sm flex-1";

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
          <h2 id={headingId} tabIndex={-1} className="flex flex-wrap items-center gap-2 text-base font-bold outline-none">
            <PriorityBadge level={spot.priorityLevel} />
            <span>{new Intl.ListFormat(language, { type: "unit" }).format(spot.wasteTypes.map((type) => WASTE_TYPE_LABELS[type][language])) || "—"}</span>
          </h2>
          <p className="text-sm">
            {spot.amount && spot.amount !== "none" ? `${AMOUNT_LABELS[spot.amount][language]} · ` : ""}
            {t("reportsCount", { count: spot.reportCount })} · {t("reportedAgo", { time: formatAge(new Date(spot.firstReportedAt), now, language) })}
          </p>
          {distanceM !== null && <p className="text-sm font-semibold">{t("distanceAway", { distance: formatDistance(distanceM, language) })}</p>}
          {spot.isHazard && (
            <p className="chip w-fit bg-danger text-white">
              <Icon name="hazard" className="h-3.5 w-3.5" />
              {t("hazardBadge")}
            </p>
          )}
          {spot.isAssignedToMe && (
            <p className="chip w-fit bg-ink text-sand">
              <Icon name="star" className="h-3.5 w-3.5" />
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
            <Icon name="mic" className="me-1 inline h-4 w-4 align-[-2px]" />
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
            <li key={`${index}-${reason.code}`} className="chip bg-ink/[0.06] font-medium">
              {reason.text[language]}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <a href={directionsUrl(spot.lat, spot.lng)} target="_blank" rel="noopener noreferrer" className={`${actionButton} btn-secondary`}>
          {t("directions")}
          <span className="sr-only"> ({t("opensNewTab")})</span>
        </a>
        {spot.canClaim && (
          <button type="button" onClick={onClaim} disabled={isBusy} className={`${actionButton} btn-primary`}>
            {t("claim")}
          </button>
        )}
        {spot.isClaimedByMe && (spot.status === "claimed" || spot.status === "pending_review") && (
          <Link href={`/responder/cleanup/${spot.id}`} className={`${actionButton} btn-accent`}>
            {spot.status === "claimed" && <Icon name="camera" className="h-4 w-4" />}
            {spot.status === "claimed" ? t("takeAfterPhoto") : t("continueReview")}
          </Link>
        )}
        {spot.canRelease && (
          <button type="button" onClick={onRelease} disabled={isBusy} className={`${actionButton} btn-secondary`}>
            {t("release")}
          </button>
        )}
      </div>
    </article>
  );
}
