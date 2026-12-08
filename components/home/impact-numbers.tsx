"use client";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/nav/icons";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { getPublicSpots } from "@/lib/public/client-api";
import { summarise, type SpotSummary } from "@/lib/public/spots";

const TILES: readonly { readonly key: keyof SpotSummary; readonly label: MessageKey; readonly icon: IconName }[] = [
  { key: "reports", label: "impactReports", icon: "camera" },
  { key: "open", label: "impactOpen", icon: "clock" },
  { key: "inProgress", label: "impactInProgress", icon: "refresh" },
  { key: "cleaned", label: "impactCleaned", icon: "check" },
];

/**
 * Live totals from the public (rounded, cached) map data. The tiles keep their size while
 * loading, so nothing below them jumps; on error they are left out quietly.
 */
export function ImpactNumbers() {
  const { t, language } = useI18n();
  const [summary, setSummary] = useState<SpotSummary | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const locale = language === "ar" ? "ar-AE" : "en-AE";

  useEffect(() => {
    let isCancelled = false;
    getPublicSpots()
      .then((spots) => {
        if (!isCancelled) {
          setSummary(summarise(spots));
        }
      })
      .catch((error: unknown) => {
        console.warn("Home totals unavailable", error);
        if (!isCancelled) {
          setHasFailed(true);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, []);

  if (hasFailed) {
    return null;
  }
  return (
    <section aria-labelledby="impact-heading" className="flex flex-col gap-3">
      <h2 id="impact-heading" className="text-sm font-semibold text-muted">
        {t("impactTitle")}
      </h2>
      {summary && summary.reports === 0 ? (
        <p className="font-semibold">{t("impactEmpty")}</p>
      ) : (
        <dl
          className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line shadow-[var(--shadow-soft)] ring-1 ring-line sm:grid-cols-4"
          aria-busy={summary === null}
        >
          {TILES.map((tile) => (
            <div key={tile.key} className="flex min-h-28 flex-col justify-between gap-3 bg-paper p-5">
              <dt className="flex items-center gap-2 text-sm font-medium text-muted">
                <Icon name={tile.icon} className="h-4 w-4" />
                {t(tile.label)}
              </dt>
              <dd className="text-4xl font-extrabold num">{summary ? summary[tile.key].toLocaleString(locale) : <span aria-hidden="true">—</span>}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
