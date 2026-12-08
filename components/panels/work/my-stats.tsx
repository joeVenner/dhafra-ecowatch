"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { getWorkStats } from "@/lib/responders/client-api";
import type { WorkStats } from "@/lib/work/stats";

const TILES: readonly { readonly key: keyof WorkStats; readonly label: MessageKey }[] = [
  { key: "assignedNow", label: "statAssigned" },
  { key: "cleanups", label: "statCleanups" },
  { key: "kgRemoved", label: "statKg" },
  { key: "bagsFilled", label: "statBags" },
  { key: "points", label: "statPoints" },
];

/** The worker's own numbers. Helpful, not essential: on failure the block is simply left out. */
export function MyStats({ token }: { readonly token: string }) {
  const { t, language } = useI18n();
  const [stats, setStats] = useState<WorkStats | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const locale = language === "ar" ? "ar-AE" : "en-AE";

  useEffect(() => {
    let isCancelled = false;
    const load = () => {
      getWorkStats(token)
        .then((value) => {
          if (!isCancelled) {
            setStats(value);
            setHasFailed(false);
          }
        })
        .catch((error: unknown) => {
          console.warn("Work stats unavailable", error);
          if (!isCancelled) {
            setHasFailed(true);
          }
        });
    };
    // Coming back from a clean-up (another page or the camera) refreshes the numbers.
    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        load();
      }
    };
    load();
    document.addEventListener("visibilitychange", handleVisible);
    return () => {
      isCancelled = true;
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, [token]);

  if (!stats) {
    return hasFailed ? <p className="text-sm">{t("statsUnavailable")}</p> : null;
  }
  return (
    <section aria-labelledby="my-stats-heading" className="flex flex-col gap-3">
      <h2 id="my-stats-heading" className="text-xl font-bold">
        {t("myStatsTitle")}
      </h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {TILES.map((tile) => (
          <div key={tile.key} className="card flex flex-col gap-1 p-3">
            <dt className="text-sm font-semibold">{t(tile.label)}</dt>
            <dd className="text-2xl font-extrabold">{stats[tile.key].toLocaleString(locale)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
