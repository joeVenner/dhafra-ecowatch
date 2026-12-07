"use client";

import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap } from "leaflet";
import { useEffect, useRef } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { LEVEL_LABELS, WASTE_TYPE_LABELS } from "@/lib/i18n/messages";
import { MARKER_STYLES, markerKind } from "@/lib/public/marker";
import type { PublicSpot } from "@/lib/public/spots";

/** Al Dhafra region, used when there are no spots yet. */
const DEFAULT_CENTER: [number, number] = [23.4, 53.6];
const DEFAULT_ZOOM = 8;
const MARKER_SIZE = 30;

/**
 * Leaflet map of rounded public spots. Leaflet touches `window`, so it is imported
 * inside the effect and only ever runs in the browser.
 */
export function SpotMap({ spots, statusLabel }: { readonly spots: readonly PublicSpot[]; readonly statusLabel: (spot: PublicSpot) => string }) {
  const { t, language } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);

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
      mapRef.current?.remove();
      const map = L.map(container, { zoomControl: true, attributionControl: true }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);
      mapRef.current = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        // OSM's tile policy needs a referrer; send only our origin, never the page path.
        referrerPolicy: "strict-origin-when-cross-origin",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);

      const points: [number, number][] = [];
      for (const spot of spots) {
        const style = MARKER_STYLES[markerKind(spot.status, spot.priorityLevel)];
        const icon = document.createElement("div");
        icon.textContent = style.symbol;
        icon.style.cssText = `width:${MARKER_SIZE}px;height:${MARKER_SIZE}px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 16px/1 system-ui;background:${style.background};color:${style.foreground};border:2px solid #1c1917;box-shadow:0 1px 3px rgba(0,0,0,.4)`;
        // Popup built from DOM text nodes, never HTML strings.
        const popup = document.createElement("div");
        popup.dir = language === "ar" ? "rtl" : "ltr";
        const title = document.createElement("strong");
        title.textContent = spot.wasteTypes.map((type) => WASTE_TYPE_LABELS[type][language]).join(language === "ar" ? "، " : ", ") || "—";
        const details = document.createElement("div");
        details.textContent = `${statusLabel(spot)} · ${t("priority")}: ${LEVEL_LABELS[spot.priorityLevel][language]} · ${t("reportsCount", { count: spot.reportCount })}`;
        popup.append(title, details);
        L.marker([spot.lat, spot.lng], {
          icon: L.divIcon({ html: icon, className: "", iconSize: [MARKER_SIZE, MARKER_SIZE], iconAnchor: [MARKER_SIZE / 2, MARKER_SIZE / 2] }),
          keyboard: true,
          title: `${statusLabel(spot)}, ${LEVEL_LABELS[spot.priorityLevel][language]}`,
        })
          .bindPopup(popup)
          .addTo(map);
        points.push([spot.lat, spot.lng]);
      }
      if (points.length > 0) {
        map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 14 });
      }
    });
    return () => {
      isCancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [spots, language, t, statusLabel]);

  return <div ref={containerRef} role="region" aria-label={t("mapTitle")} dir="ltr" className="h-[60dvh] min-h-80 w-full rounded-2xl border-2 border-ink" />;
}
