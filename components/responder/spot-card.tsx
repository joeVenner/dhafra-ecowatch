"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { Icon } from "@/components/nav/icons";
import { PriorityBadge } from "@/components/ui/priority-badge";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { AMOUNT_LABELS, WASTE_TYPE_LABELS } from "@/lib/i18n/messages";
import { formatAge, formatDistance } from "@/lib/responders/format";
import type { WorklistEntry } from "@/lib/responders/worklist";

const actionButton = "btn btn-sm flex-1";

/** Where a worker opens one spot in full (reports, photos, AI description, directions). */
export function spotDetailsHref(spotId: string): string {
  return `/console/work/${encodeURIComponent(spotId)}`;
}

export interface SpotCardProps {
  readonly spot: WorklistEntry;
  readonly distanceM: number | null;
  readonly now: Date;
  readonly isBusy: boolean;
  readonly isSelected: boolean;
  readonly headingLevel: 2 | 3;
  readonly onSelect: () => void;
  readonly onClaim: () => void;
  readonly onRelease: () => void;
}

/**
 * One spot in the worklist. Clicking the card (outside its buttons and links) selects it on
 * the map; "Details" opens the full spot page.
 */
export function SpotCard({ spot, distanceM, now, isBusy, isSelected, headingLevel, onSelect, onClaim, onRelease }: SpotCardProps) {
  const { t, language } = useI18n();
  const headingId = `spot-${spot.id}`;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const title = new Intl.ListFormat(language, { type: "unit" }).format(spot.wasteTypes.map((type) => WASTE_TYPE_LABELS[type][language])) || "—";

  const selectFromCard = (event: MouseEvent<HTMLElement>) => {
    if (event.target instanceof Element && event.target.closest("a, button")) {
      return;
    }
    onSelect();
  };

  return (
    // Selecting from the card is a pointer shortcut; keyboard users select markers on the map (Enter) or open Details.
    <article
      aria-labelledby={headingId}
      // Clear of the sticky console header when scrolled or focused into view.
      style={{ scrollMarginTop: "5rem" }}
      data-selected={isSelected || undefined}
      onClick={selectFromCard}
      className={`card flex cursor-pointer flex-col gap-3 p-3 transition-[box-shadow,border-color] ${
        isSelected ? "border-ink shadow-lift ring-2 ring-ink" : "hover:border-line-strong"
      }`}
    >
      <div className="flex gap-3">
        {spot.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
          <img src={spot.photoUrl} alt={t("spotPhotoAlt")} className="h-20 w-20 shrink-0 rounded-xl object-cover" loading="lazy" />
        ) : (
          <div aria-hidden="true" className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-sand-deep text-muted">
            <Icon name="image" className="h-6 w-6" />
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <PriorityBadge level={spot.priorityLevel} />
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
          </div>
          <Heading id={headingId} tabIndex={-1} className="text-base font-bold leading-snug outline-none">
            {title}
          </Heading>
          <p className="text-sm text-muted">
            {spot.amount && spot.amount !== "none" ? `${AMOUNT_LABELS[spot.amount][language]} · ` : ""}
            {t("reportsCount", { count: spot.reportCount })} · {t("reportedAgo", { time: formatAge(new Date(spot.firstReportedAt), now, language) })}
          </p>
          {distanceM !== null && (
            <p className="flex items-center gap-1 text-sm font-semibold">
              <Icon name="navigate" className="h-4 w-4" />
              {t("distanceAway", { distance: formatDistance(distanceM, language) })}
            </p>
          )}
          {spot.status === "claimed" && <p className="text-sm font-semibold">{spot.isClaimedByMe ? t("claimedByMe") : t("claimedByOther")}</p>}
          {spot.status === "pending_review" && <p className="text-sm font-semibold">{t("awaitingReview")}</p>}
        </div>
      </div>
      {spot.voiceNote && (
        <blockquote className="rounded-lg border-s-4 border-ink bg-ink/[0.04] px-3 py-2 text-sm">
          <p className="flex items-center gap-1 font-semibold">
            <Icon name="mic" className="h-4 w-4" />
            {t("voiceFromReporter")}
            <span className="font-normal text-muted">· {t("voiceMachineTranslated")}</span>
          </p>
          {/* Shown in the worker's language when a translation exists; dir="auto" handles any script. */}
          <p dir="auto" className="line-clamp-2">
            {(language === "ar" ? spot.voiceNote.ar : spot.voiceNote.en) ?? spot.voiceNote.original}
          </p>
        </blockquote>
      )}
      <div className="flex flex-wrap gap-2">
        <Link href={spotDetailsHref(spot.id)} className={`${actionButton} btn-secondary`}>
          <Icon name="list" className="h-4 w-4" />
          {t("spotOpenDetails")}
        </Link>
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
          <button type="button" onClick={onRelease} disabled={isBusy} className={`${actionButton} btn-quiet`}>
            {t("release")}
          </button>
        )}
      </div>
    </article>
  );
}
