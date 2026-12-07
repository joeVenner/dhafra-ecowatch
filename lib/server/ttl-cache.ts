/**
 * A tiny per-instance cache for public, non-personal data: at most one load per window,
 * and concurrent callers share the in-flight load. A failed load is not cached.
 * This bounds database work for unauthenticated routes even when no CDN sits in front.
 */
export interface TtlCache<T> {
  get(): Promise<T>;
}

export function createTtlCache<T>(load: () => Promise<T>, ttlMs: () => number, now: () => number = Date.now): TtlCache<T> {
  let entry: { readonly value: Promise<T>; readonly expiresAt: number } | null = null;
  return {
    get() {
      const ttl = ttlMs();
      if (ttl <= 0) {
        return load();
      }
      if (entry && entry.expiresAt > now()) {
        return entry.value;
      }
      const value = load();
      const current = { value, expiresAt: now() + ttl };
      entry = current;
      value.catch(() => {
        if (entry === current) {
          entry = null;
        }
      });
      return value;
    },
  };
}
