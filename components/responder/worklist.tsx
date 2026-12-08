"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "@/lib/camera/use-location";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { getWorklist, setClaim } from "@/lib/responders/client-api";
import type { WorklistEntry } from "@/lib/responders/worklist";
import { distanceMeters } from "@/lib/rules/geo";
import { getAccessToken } from "@/lib/supabase/browser";
import { SpotCard } from "./spot-card";

/** Refresh before the 15-minute signed photo links expire. */
const AUTO_REFRESH_MS = 10 * 60 * 1000;

interface Loaded {
  readonly spots: readonly WorklistEntry[];
  readonly loadedAt: Date;
  readonly isTruncated: boolean;
}

function toMessage(error: unknown): MessageKey {
  return error instanceof ReportApiError ? error.messageKey : "errorGeneric";
}

/** Responder worklist (US-5): sorted spots, distance from here, claim and release. */
/** headingLevel: 1 on its own page (/responder), 2 under a console page title. */
export function Worklist({ headingLevel = 1 }: { readonly headingLevel?: 1 | 2 } = {}) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const { t } = useI18n();
  const location = useLocation();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<MessageKey | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [busySpotId, setBusySpotId] = useState<string | null>(null);
  const isBusyRef = useRef(false);
  // Only the newest request may update the list; older responses are ignored.
  const requestIdRef = useRef(0);

  const load = useCallback(async (): Promise<boolean> => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    try {
      const result = await getWorklist(await getAccessToken());
      if (requestId === requestIdRef.current) {
        setLoaded({ spots: result.spots, isTruncated: result.isTruncated, loadedAt: new Date() });
        setError(null);
      }
      return true;
    } catch (caught) {
      // Keep the last good list on screen; show the problem inline.
      if (requestId === requestIdRef.current) {
        setError(toMessage(caught));
      }
      return false;
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    // Deferred so the effect never sets state synchronously.
    const first = window.setTimeout(() => void load(), 0);
    const interval = window.setInterval(() => void load(), AUTO_REFRESH_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, [load]);

  const act = async (spotId: string, action: "claim" | "release") => {
    if (isBusyRef.current) {
      return;
    }
    isBusyRef.current = true;
    setBusySpotId(spotId);
    setError(null);
    try {
      await setClaim(await getAccessToken(), spotId, action);
      setAnnouncement(action === "claim" ? t("claimedByMe") : t("released"));
    } catch (caught) {
      setError(toMessage(caught));
    } finally {
      await load();
      isBusyRef.current = false;
      setBusySpotId(null);
      // The card's buttons change after an action; keep keyboard focus on that card.
      document.getElementById(`spot-${spotId}`)?.focus();
    }
  };

  const here = location.status === "fix" ? location.fix : null;

  return (
    <section aria-labelledby="worklist-heading" aria-busy={isLoading} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <Heading id="worklist-heading" className={headingLevel === 1 ? "text-3xl font-extrabold" : "text-2xl font-bold"}>
          {t("worklistTitle")}
        </Heading>
        <button
          type="button"
          onClick={() => void load()}
          disabled={isLoading}
          className="min-h-12 rounded-full border-2 border-ink px-5 text-base font-semibold disabled:opacity-40 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {isLoading ? t("loading") : t("refresh")}
        </button>
      </div>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {error && (
        <p role="alert" className="rounded-lg border-2 border-danger p-3 font-semibold text-danger">
          {t(error)}
        </p>
      )}
      {!loaded && isLoading && <p role="status">{t("loading")}</p>}
      {loaded && loaded.spots.length === 0 && <p className="text-lg">{t("worklistEmpty")}</p>}
      {loaded && loaded.spots.length > 0 && (
        <ul className="flex flex-col gap-3">
          {loaded.spots.map((spot) => (
            <li key={spot.id}>
              <SpotCard
                spot={spot}
                distanceM={here ? distanceMeters(here, spot) : null}
                now={loaded.loadedAt}
                isBusy={busySpotId !== null}
                onClaim={() => void act(spot.id, "claim")}
                onRelease={() => void act(spot.id, "release")}
              />
            </li>
          ))}
        </ul>
      )}
      {loaded?.isTruncated && <p className="text-sm">{t("worklistTruncated")}</p>}
    </section>
  );
}
