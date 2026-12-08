"use client";

import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap } from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import { markerElement } from "@/components/map/marker-element";
import { Icon } from "@/components/nav/icons";
import type { LocationState } from "@/lib/camera/use-location";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { COMPASS_LABELS } from "@/lib/i18n/messages";
import { MARKER_STYLES, markerKind } from "@/lib/public/marker";
import { formatDistance } from "@/lib/responders/format";
import { directionsUrl, type WorklistEntry } from "@/lib/responders/worklist";
import { bearingDegrees, compassPoint, distanceMeters, type LatLng } from "@/lib/rules/geo";

const SPOT_MARKER_SIZE = 34;

/** Small map: the spot, the worker (when known) and a straight line between them. Created once per spot. */
function DirectionsMap({ spot, here }: { readonly spot: WorklistEntry; readonly here: LatLng | null }) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const overlayRef = useRef<import("leaflet").LayerGroup | null>(null);
  const lineRef = useRef<import("leaflet").Polyline | null>(null);
  const dotRef = useRef<import("leaflet").CircleMarker | null>(null);
  const hasFittedRef = useRef(false);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    const container = containerRef.current;
    if (!container) {
      return;
    }
    void import("leaflet").then((L) => {
      if (isCancelled) {
        return;
      }
      leafletRef.current = L;
      const map = L.map(container, { zoomControl: true, attributionControl: true }).setView([spot.lat, spot.lng], 14);
      mapRef.current = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        referrerPolicy: "strict-origin-when-cross-origin",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      const style = MARKER_STYLES[markerKind(spot.status, spot.priorityLevel)];
      L.marker([spot.lat, spot.lng], {
        icon: L.divIcon({
          html: markerElement(style, SPOT_MARKER_SIZE, true),
          className: "",
          iconSize: [SPOT_MARKER_SIZE, SPOT_MARKER_SIZE],
          iconAnchor: [SPOT_MARKER_SIZE / 2, SPOT_MARKER_SIZE / 2],
        }),
        keyboard: false,
        interactive: false,
      }).addTo(map);
      overlayRef.current = L.layerGroup().addTo(map);
      setIsReady(true);
    });
    return () => {
      isCancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      overlayRef.current = null;
      lineRef.current = null;
      dotRef.current = null;
    };
    // The map belongs to one spot; its position never changes while the page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spot.id]);

  // The worker moves while walking: update the line and dot in place, and fit the view only
  // once (the first fix), so a worker who zooms the map is not snapped back on every fix.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const overlay = overlayRef.current;
    if (!isReady || !L || !map || !overlay) {
      return;
    }
    if (!here) {
      overlay.clearLayers();
      lineRef.current = null;
      dotRef.current = null;
      return;
    }
    if (lineRef.current && dotRef.current) {
      lineRef.current.setLatLngs([
        [here.lat, here.lng],
        [spot.lat, spot.lng],
      ]);
      dotRef.current.setLatLng([here.lat, here.lng]);
      return;
    }
    lineRef.current = L.polyline(
      [
        [here.lat, here.lng],
        [spot.lat, spot.lng],
      ],
      { color: "#1c1917", weight: 3, dashArray: "6 8", interactive: false },
    ).addTo(overlay);
    dotRef.current = L.circleMarker([here.lat, here.lng], { radius: 8, color: "#ffffff", weight: 3, fillColor: "#1d4ed8", fillOpacity: 1 })
      .bindTooltip(t("youAreHere"))
      .addTo(overlay);
    if (!hasFittedRef.current) {
      hasFittedRef.current = true;
      map.fitBounds(
        L.latLngBounds([
          [here.lat, here.lng],
          [spot.lat, spot.lng],
        ]),
        { padding: [36, 36], maxZoom: 15 },
      );
    }
  }, [isReady, here, spot.lat, spot.lng, t]);

  return <div ref={containerRef} role="region" aria-label={t("directionsMapLabel")} dir="ltr" className="isolate h-56 w-full overflow-hidden rounded-xl border border-line bg-sand-deep" />;
}

/**
 * Getting to a spot without leaving the app: a map with the straight line from the worker,
 * distance and compass direction, and the exact coordinates to copy. Google Maps stays as a
 * secondary option. The worker's exact position never leaves the phone; like any map view,
 * the tiles around it are requested from OpenStreetMap.
 */
export function DirectionsPanel({ spot, location }: { readonly spot: WorklistEntry; readonly location: LocationState }) {
  const { t, language } = useI18n();
  const [announcement, setAnnouncement] = useState("");
  const hereLat = location.status === "fix" ? location.fix.lat : null;
  const hereLng = location.status === "fix" ? location.fix.lng : null;
  // Stable while the position is unchanged, so the map is not redrawn on every render.
  const here = useMemo<LatLng | null>(() => (hereLat !== null && hereLng !== null ? { lat: hereLat, lng: hereLng } : null), [hereLat, hereLng]);
  const coordinates = `${spot.lat.toFixed(5)}, ${spot.lng.toFixed(5)}`;

  const copyCoordinates = async () => {
    try {
      await navigator.clipboard.writeText(coordinates);
      setAnnouncement(t("coordinatesCopied"));
    } catch (error) {
      // Clipboard access can be refused; the coordinates stay visible to copy by hand.
      console.error("[work] copying coordinates failed", error);
    }
  };

  return (
    <section aria-labelledby="directions-heading" className="card flex flex-col gap-3 p-4">
      <h2 id="directions-heading" className="flex items-center gap-2 text-lg font-bold">
        <Icon name="navigate" className="h-5 w-5" />
        {t("directionsTitle")}
      </h2>
      <DirectionsMap spot={spot} here={here} />
      {here ? (
        <p className="text-xl font-extrabold num">
          {t("distanceBearing", {
            distance: formatDistance(distanceMeters(here, spot), language),
            direction: COMPASS_LABELS[compassPoint(bearingDegrees(here, spot))][language],
          })}
        </p>
      ) : (
        <p className="text-sm text-muted">{t("directionsNeedLocation")}</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-ink/[0.04] px-3 py-2">
        <p className="flex flex-col text-sm">
          <span className="text-xs font-medium text-muted">{t("coordinatesLabel")}</span>
          <span dir="ltr" className="font-semibold num">
            {coordinates}
          </span>
        </p>
        <button type="button" onClick={() => void copyCoordinates()} className="btn btn-quiet btn-sm">
          <Icon name="copy" className="h-4 w-4" />
          {t("copyCoordinates")}
        </button>
      </div>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <a href={directionsUrl(spot.lat, spot.lng)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
        <Icon name="external" className="h-4 w-4" />
        {t("openInGoogleMaps")}
        <span className="sr-only"> ({t("opensNewTab")})</span>
      </a>
    </section>
  );
}
