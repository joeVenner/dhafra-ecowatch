"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { getPublicSpots } from "@/lib/public/client-api";
import { summarise, type SpotSummary } from "@/lib/public/spots";

const TILES: readonly { readonly key: keyof SpotSummary; readonly label: MessageKey }[] = [
  { key: "reports", label: "impactReports" },
  { key: "open", label: "impactOpen" },
  { key: "inProgress", label: "impactInProgress" },
  { key: "cleaned", label: "impactCleaned" },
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
      <h2 id="impact-heading" className="text-2xl font-extrabold">
        {t("impactTitle")}
      </h2>
      {summary && summary.reports === 0 ? (
        <p className="font-semibold">{t("impactEmpty")}</p>
      ) : (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-busy={summary === null}>
          {TILES.map((tile) => (
            <div key={tile.key} className="card flex min-h-24 flex-col justify-between gap-1 p-4">
              <dt className="text-sm font-semibold">{t(tile.label)}</dt>
              <dd className="text-3xl font-extrabold">{summary ? summary[tile.key].toLocaleString(locale) : <span aria-hidden="true">—</span>}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
