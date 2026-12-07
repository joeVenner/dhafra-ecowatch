"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { getPublicSpots } from "@/lib/public/client-api";
import { summarise, type SpotSummary } from "@/lib/public/spots";

function formatCount(value: number, language: "ar" | "en"): string {
  return value.toLocaleString(language === "ar" ? "ar-AE" : "en-AE");
}

/**
 * One line of live totals from the public (rounded, cached) map data. Shows nothing until
 * there is at least one report, and nothing on error: the home screen must work offline-ish.
 * The line keeps its height while loading so nothing below it jumps.
 */
export function HomeStats() {
  const { t, language } = useI18n();
  const [summary, setSummary] = useState<SpotSummary | null>(null);

  useEffect(() => {
    let isCancelled = false;
    getPublicSpots()
      .then((spots) => !isCancelled && setSummary(summarise(spots)))
      .catch((error: unknown) => console.warn("Home totals unavailable", error));
    return () => {
      isCancelled = true;
    };
  }, []);

  return (
    <p className="min-h-6 text-base font-semibold">
      {summary && summary.reports > 0 ? t("homeStats", { reports: formatCount(summary.reports, language), cleaned: formatCount(summary.cleaned, language) }) : null}
    </p>
  );
}
