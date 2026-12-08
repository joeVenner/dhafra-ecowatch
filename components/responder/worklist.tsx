"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/nav/icons";
import { PriorityBadge } from "@/components/ui/priority-badge";
import { WorkMap } from "@/components/work/work-map";
import { useLocation } from "@/lib/camera/use-location";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { WASTE_TYPE_LABELS, type MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { getWorklist, setClaim } from "@/lib/responders/client-api";
import type { WorklistEntry } from "@/lib/responders/worklist";
import { formatDistance } from "@/lib/responders/format";
import { distanceMeters, type LatLng } from "@/lib/rules/geo";
import { getAccessToken } from "@/lib/supabase/browser";
import { SpotCard, spotDetailsHref } from "./spot-card";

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

type View = "list" | "map";

/** On phones in map view: the picked spot, short, with a way into its details. Not an article (the list keeps those). */
function SelectedPreview({ spot, here }: { readonly spot: WorklistEntry; readonly here: LatLng | null }) {
  const { t, language } = useI18n();
  const title = new Intl.ListFormat(language, { type: "unit" }).format(spot.wasteTypes.map((type) => WASTE_TYPE_LABELS[type][language])) || "—";
  return (
    <div className="card flex items-center gap-3 p-3">
      {spot.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
        <img src={spot.photoUrl} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <PriorityBadge level={spot.priorityLevel} />
        <p className="truncate font-bold">{title}</p>
        {here && <p className="text-sm text-muted">{t("distanceAway", { distance: formatDistance(distanceMeters(here, spot), language) })}</p>}
      </div>
      <Link href={spotDetailsHref(spot.id)} className="btn btn-primary btn-sm shrink-0">
        {t("spotOpenDetails")}
        <Icon name="chevron" className="h-4 w-4" />
      </Link>
    </div>
  );
}

/**
 * Responder worklist (US-5): sorted spots next to a map of them, distance from here, claim and
 * release. Side by side when there is room (container query), with a list/map switch on phones.
 * headingLevel: 1 on its own page (/responder), 2 under a console page title.
 */
export function Worklist({ headingLevel = 1 }: { readonly headingLevel?: 1 | 2 } = {}) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const { t } = useI18n();
  const location = useLocation();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<MessageKey | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [busySpotId, setBusySpotId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<View>("list");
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

  const hereLat = location.status === "fix" ? location.fix.lat : null;
  const hereLng = location.status === "fix" ? location.fix.lng : null;
  // A stable object, so the map only moves the "you are here" dot when the position changes.
  const here = useMemo<LatLng | null>(() => (hereLat !== null && hereLng !== null ? { lat: hereLat, lng: hereLng } : null), [hereLat, hereLng]);
  const spots = loaded?.spots ?? [];
  const selected = spots.find((spot) => spot.id === selectedId) ?? null;

  /** From the map: highlight the card and, when the list is showing, scroll it into view. */
  const selectFromMap = useCallback((spotId: string) => {
    setSelectedId(spotId);
    const card = document.getElementById(`spot-${spotId}`)?.closest("article");
    if (card && card.offsetParent !== null) {
      card.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }, []);

  return (
    <section aria-labelledby="worklist-heading" aria-busy={isLoading} className="@container flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <Heading id="worklist-heading" className={headingLevel === 1 ? "text-3xl font-extrabold" : "text-2xl font-bold"}>
            {t("worklistTitle")}
          </Heading>
          {loaded && <span className="text-sm font-medium text-muted num">{t("worklistCount", { count: loaded.spots.length })}</span>}
        </div>
        <div className="flex items-center gap-2">
          <div role="group" aria-label={t("worklistViewAs")} className="flex rounded-[0.625rem] bg-ink/[0.06] p-0.5 @3xl:hidden">
            {(["list", "map"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                onClick={() => setView(option)}
                className={`btn btn-sm min-h-10 px-3 ${view === option ? "bg-paper text-ink shadow-soft" : "btn-quiet text-muted"}`}
              >
                <Icon name={option === "list" ? "list" : "map"} className="h-4 w-4" />
                {t(option === "list" ? "viewAsList" : "viewAsMap")}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => void load()} disabled={isLoading} className="btn btn-secondary btn-sm">
            <Icon name="refresh" className="h-4 w-4" />
            {isLoading ? t("loading") : t("refresh")}
          </button>
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/[0.06] px-3 py-2.5 text-sm font-semibold text-danger">
          {t(error)}
        </p>
      )}
      {!loaded && isLoading && <p role="status">{t("loading")}</p>}
      {loaded && loaded.spots.length === 0 && <p className="text-lg">{t("worklistEmpty")}</p>}
      {loaded && loaded.spots.length > 0 && (
        <div className="grid gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] @3xl:items-start">
          <ul className={`${view === "map" ? "hidden @3xl:flex" : "flex"} flex-col gap-3`}>
            {loaded.spots.map((spot) => (
              <li key={spot.id}>
                <SpotCard
                  spot={spot}
                  distanceM={here ? distanceMeters(here, spot) : null}
                  now={loaded.loadedAt}
                  isBusy={busySpotId !== null}
                  isSelected={spot.id === selectedId}
                  headingLevel={headingLevel === 1 ? 2 : 3}
                  onSelect={() => setSelectedId(spot.id)}
                  onClaim={() => void act(spot.id, "claim")}
                  onRelease={() => void act(spot.id, "release")}
                />
              </li>
            ))}
          </ul>
          <div className={`${view === "list" ? "hidden @3xl:flex" : "flex"} flex-col gap-3 @3xl:sticky @3xl:top-20`}>
            <WorkMap spots={spots} selectedId={selectedId} onSelect={selectFromMap} here={here} className="h-[58dvh] min-h-72 @3xl:h-[calc(100dvh-7rem)]" />
            <div className="@3xl:hidden">
              {selected ? <SelectedPreview spot={selected} here={here} /> : <p className="text-sm text-muted">{t("worklistMapHint")}</p>}
            </div>
          </div>
        </div>
      )}
      {loaded?.isTruncated && <p className="text-sm">{t("worklistTruncated")}</p>}
    </section>
  );
}
