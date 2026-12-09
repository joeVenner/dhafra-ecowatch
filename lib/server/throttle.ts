/**
 * A per-instance "once per window" check per person, for routes that do real database or AI
 * work on demand. A cheap first line only: the AI budget and its per-person limits are the cap.
 */
export interface Throttle {
  /** True when this person already went within the window; otherwise records now. */
  isTooSoon(userId: string, now: number): boolean;
}

/** Forget people after this many entries pile up. */
const PRUNE_ABOVE = 500;

export function createThrottle(windowMs: number): Throttle {
  const lastAt = new Map<string, number>();
  return {
    isTooSoon(userId, now) {
      const last = lastAt.get(userId);
      if (last !== undefined && now - last < windowMs) {
        return true;
      }
      lastAt.set(userId, now);
      if (lastAt.size > PRUNE_ABOVE) {
        for (const [id, at] of lastAt) {
          if (now - at >= windowMs) {
            lastAt.delete(id);
          }
        }
      }
      return false;
    },
  };
}
