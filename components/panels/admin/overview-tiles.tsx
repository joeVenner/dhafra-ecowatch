"use client";

import type { OverviewTotals } from "@/lib/admin/overview";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";

const TILES: readonly { readonly key: keyof OverviewTotals; readonly label: MessageKey }[] = [
  { key: "openSpots", label: "tileOpen" },
  { key: "inProgressSpots", label: "tileInProgress" },
  { key: "cleanedSpots", label: "tileCleaned" },
  { key: "needsReview", label: "tileNeedsReview" },
  { key: "reports", label: "tileReports" },
  { key: "flaggedSpots", label: "tileFlagged" },
  { key: "activeStaff", label: "tileStaff" },
  { key: "aiCallsToday", label: "tileAiCalls" },
];

/** Live totals as a grid of number tiles: label first, so the number is read in context. */
export function OverviewTiles({ totals }: { readonly totals: OverviewTotals }) {
  const { t, language } = useI18n();
  const locale = language === "ar" ? "ar-AE" : "en-AE";
  return (
    <section aria-labelledby="totals-heading" className="flex flex-col gap-3">
      <h2 id="totals-heading" className="text-xl font-bold">
        {t("adminTotalsTitle")}
      </h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TILES.map((tile) => (
          <div key={tile.key} className="card flex flex-col gap-1 p-3">
            <dt className="text-sm font-semibold">{t(tile.label)}</dt>
            <dd className="text-3xl font-extrabold">{totals[tile.key].toLocaleString(locale)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
