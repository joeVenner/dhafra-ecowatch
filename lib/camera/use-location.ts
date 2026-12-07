"use client";

import { useEffect, useState } from "react";

/**
 * Watches the device position with high accuracy from the moment the camera opens,
 * so a good fix is usually ready by the time the reporter taps capture.
 */

export interface LocationFix {
  readonly lat: number;
  readonly lng: number;
  readonly accuracyM: number;
  readonly timestamp: number;
}

/** A better but older fix is kept only this long, so a walking reporter never sends stale coordinates. */
const KEEP_BETTER_FIX_MS = 15_000;

export type LocationState =
  | { readonly status: "waiting" }
  | { readonly status: "denied" }
  | { readonly status: "unavailable" }
  | { readonly status: "fix"; readonly fix: LocationFix };

export function useLocation(): LocationState {
  const [state, setState] = useState<LocationState>({ status: "waiting" });

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      // Deferred so the effect itself never sets state synchronously.
      const timer = window.setTimeout(() => setState({ status: "unavailable" }), 0);
      return () => window.clearTimeout(timer);
    }
    const watchId = navigator.geolocation.watchPosition(
      (position) =>
        setState((previous) => {
          const next: LocationFix = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracyM: position.coords.accuracy,
            timestamp: position.timestamp,
          };
          // Keep a much better recent fix over a poor new one, but never past KEEP_BETTER_FIX_MS.
          const isPreviousRecent = previous.status === "fix" && next.timestamp - previous.fix.timestamp < KEEP_BETTER_FIX_MS;
          if (previous.status === "fix" && isPreviousRecent && next.accuracyM > previous.fix.accuracyM * 2) {
            return previous;
          }
          return { status: "fix", fix: next };
        }),
      (error) => setState({ status: error.code === error.PERMISSION_DENIED ? "denied" : "unavailable" }),
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  return state;
}
