"use client";

import "leaflet/dist/leaflet.css";
import type { CircleMarker, LayerGroup, LeafletKeyboardEvent, Map as LeafletMap, Marker } from "leaflet";
import { useEffect, useRef, useState } from "react";
import { markerElement } from "@/components/map/marker-element";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { LEVEL_LABELS, WASTE_TYPE_LABELS, type Language } from "@/lib/i18n/messages";
import { MARKER_STYLES, markerKind } from "@/lib/public/marker";
import type { WorklistEntry } from "@/lib/responders/worklist";
import type { LatLng } from "@/lib/rules/geo";

type Leaflet = typeof import("leaflet");

/** Al Dhafra region, used before any spot is known. */
const DEFAULT_CENTER: [number, number] = [23.4, 53.6];
const DEFAULT_ZOOM = 8;
/** The drawn marker; the tap target around it is HIT_SIZE (44 px, spec 13). */
const MARKER_SIZE = 32;
const HIT_SIZE = 44;

function styleFor(spot: WorklistEntry) {
  return MARKER_STYLES[markerKind(spot.status, spot.priorityLevel)];
}

function labelFor(spot: WorklistEntry, language: Language): string {
  const types = spot.wasteTypes.map((type) => WASTE_TYPE_LABELS[type][language]).join(language === "ar" ? "، " : ", ");
  return `${types || "—"}, ${LEVEL_LABELS[spot.priorityLevel][language]}`;
}

function iconFor(L: Leaflet, spot: WorklistEntry, isSelected: boolean) {
  const hitArea = document.createElement("div");
  hitArea.style.cssText = `width:${HIT_SIZE}px;height:${HIT_SIZE}px;display:flex;align-items:center;justify-content:center;`;
  hitArea.append(markerElement(styleFor(spot), isSelected ? MARKER_SIZE + 6 : MARKER_SIZE, isSelected));
  return L.divIcon({ html: hitArea, className: "", iconSize: [HIT_SIZE, HIT_SIZE], iconAnchor: [HIT_SIZE / 2, HIT_SIZE / 2] });
}

export interface WorkMapProps {
  readonly spots: readonly WorklistEntry[];
  readonly selectedId: string | null;
  readonly onSelect: (spotId: string) => void;
  readonly here: LatLng | null;
  readonly className?: string;
}

/**
 * Interactive map of the worklist with exact locations (workers only). The Leaflet map is
 * created once, so selecting a spot or refreshing the list never resets the view (markers are
 * redrawn on refresh, restyled in place on selection). Markers are keyboard focusable, select
 * with Enter or Space, and are named by waste type and priority.
 */
export function WorkMap({ spots, selectedId, onSelect, here, className = "" }: WorkMapProps) {
  const { t, language } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<Leaflet | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const markersRef = useRef(new Map<string, { readonly marker: Marker; readonly spot: WorklistEntry }>());
  const hereRef = useRef<CircleMarker | null>(null);
  const hasFittedRef = useRef(false);
  const selectedRef = useRef(selectedId);
  const onSelectRef = useRef(onSelect);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Fits the view to the spots once, as soon as the map has a size (it may start hidden on phones).
  const fitOnce = () => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const container = containerRef.current;
    if (!L || !map || !container || hasFittedRef.current || container.clientWidth === 0 || markersRef.current.size === 0) {
      return;
    }
    const points = [...markersRef.current.values()].map(({ spot }) => L.latLng(spot.lat, spot.lng));
    map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 14 });
    hasFittedRef.current = true;
  };
  const fitOnceRef = useRef(fitOnce);
  useEffect(() => {
    fitOnceRef.current = fitOnce;
  });

  // Create the map once.
  useEffect(() => {
    let isCancelled = false;
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const markers = markersRef.current;
    let observer: ResizeObserver | null = null;
    void import("leaflet").then((L) => {
      if (isCancelled) {
        return;
      }
      leafletRef.current = L;
      const map = L.map(container, { zoomControl: true, attributionControl: true }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);
      mapRef.current = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        // OSM's tile policy needs a referrer; send only our origin, never the page path.
        referrerPolicy: "strict-origin-when-cross-origin",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      // The map may be revealed later (phone list/map switch); Leaflet must learn its new size.
      observer = new ResizeObserver(() => {
        map.invalidateSize();
        fitOnceRef.current();
      });
      observer.observe(container);
      setIsReady(true);
    });
    return () => {
      isCancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
      markers.clear();
      hereRef.current = null;
    };
  }, []);

  // Keep the markers in step with the list without touching the view.
  useEffect(() => {
    const L = leafletRef.current;
    const layer = layerRef.current;
    if (!isReady || !L || !layer) {
      return;
    }
    layer.clearLayers();
    markersRef.current.clear();
    for (const spot of spots) {
      const marker = L.marker([spot.lat, spot.lng], {
        icon: iconFor(L, spot, spot.id === selectedRef.current),
        keyboard: true,
        title: labelFor(spot, language),
        zIndexOffset: spot.id === selectedRef.current ? 1000 : 0,
      });
      marker.on("click", () => onSelectRef.current(spot.id));
      // Leaflet makes markers focusable buttons but only wires Enter to popups; select on Enter and Space too.
      marker.on("keydown", (event: LeafletKeyboardEvent) => {
        const { key } = event.originalEvent;
        if (key === "Enter" || key === " ") {
          event.originalEvent.preventDefault();
          onSelectRef.current(spot.id);
        }
      });
      marker.addTo(layer);
      markersRef.current.set(spot.id, { marker, spot });
    }
    fitOnceRef.current();
  }, [isReady, spots, language]);

  // Selection: restyle the two markers involved and bring the new one into view.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const previousId = selectedRef.current;
    selectedRef.current = selectedId;
    if (!isReady || !L || !map) {
      return;
    }
    const previous = previousId ? markersRef.current.get(previousId) : undefined;
    if (previous && previousId !== selectedId) {
      previous.marker.setIcon(iconFor(L, previous.spot, false)).setZIndexOffset(0);
    }
    const next = selectedId ? markersRef.current.get(selectedId) : undefined;
    if (next) {
      next.marker.setIcon(iconFor(L, next.spot, true)).setZIndexOffset(1000);
      if (!map.getBounds().pad(-0.1).contains(next.marker.getLatLng())) {
        map.panTo(next.marker.getLatLng(), { animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches });
      }
    }
  }, [isReady, selectedId]);

  // The worker's own position, when the browser shares it.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!isReady || !L || !map) {
      return;
    }
    if (!here) {
      hereRef.current?.remove();
      hereRef.current = null;
      return;
    }
    if (hereRef.current) {
      hereRef.current.setLatLng([here.lat, here.lng]);
      return;
    }
    hereRef.current = L.circleMarker([here.lat, here.lng], { radius: 8, color: "#ffffff", weight: 3, fillColor: "#1d4ed8", fillOpacity: 1 })
      .bindTooltip(t("youAreHere"))
      .addTo(map);
  }, [isReady, here, t]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={t("worklistMapLabel")}
      dir="ltr"
      className={`isolate w-full overflow-hidden rounded-2xl border border-line bg-sand-deep shadow-soft ${className}`}
    />
  );
}
