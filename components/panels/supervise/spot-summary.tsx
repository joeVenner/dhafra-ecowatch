"use client";

import { useI18n } from "@/lib/i18n/i18n-provider";
import { AMOUNT_LABELS, WASTE_TYPE_LABELS } from "@/lib/i18n/messages";
import { formatAge } from "@/lib/responders/format";
import type { AssignableSpot } from "@/lib/supervise/supervise";
import { Icon } from "@/components/nav/icons";
import { PriorityBadge } from "@/components/ui/priority-badge";

type SpotFacts = Pick<AssignableSpot, "wasteTypes" | "amount" | "priorityLevel" | "isHazard" | "reportCount" | "firstReportedAt">;

/** One line of facts about a spot: priority (text, not colour), waste, amount, reports and age. */
export function SpotSummary({ spot, headingId, now }: { readonly spot: SpotFacts; readonly headingId: string; readonly now: Date }) {
  const { t, language } = useI18n();
  const waste = new Intl.ListFormat(language, { type: "unit" }).format(spot.wasteTypes.map((type) => WASTE_TYPE_LABELS[type][language])) || "—";
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h3 id={headingId} className="flex flex-wrap items-center gap-2 font-bold">
        <PriorityBadge level={spot.priorityLevel} />
        <span>{waste}</span>
      </h3>
      <p className="text-sm">
        {spot.amount && spot.amount !== "none" ? `${AMOUNT_LABELS[spot.amount][language]} · ` : ""}
        {t("reportsCount", { count: spot.reportCount })} · {t("reportedAgo", { time: formatAge(new Date(spot.firstReportedAt), now, language) })}
      </p>
      {spot.isHazard && (
        <p className="chip w-fit bg-danger text-white">
          <Icon name="hazard" className="h-3.5 w-3.5" />
          {t("hazardBadge")}
        </p>
      )}
    </div>
  );
}
