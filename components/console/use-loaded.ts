"use client";

import { useCallback, useEffect, useState } from "react";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";

export interface Loaded<T> {
  /** Last good data; kept when a refresh fails so nobody loses their place. */
  readonly data: T | null;
  readonly loadedAt: Date;
  readonly error: MessageKey | null;
  readonly isLoading: boolean;
  /** Loads again (after a change). */
  readonly reload: () => void;
}

/** Loads one console data source with the staff token, and reloads on demand. */
export function useLoaded<T>(load: (token: string) => Promise<T>, token: string): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [loadedAt, setLoadedAt] = useState(() => new Date());
  const [error, setError] = useState<MessageKey | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    let isCancelled = false;
    load(token)
      .then((value) => {
        if (!isCancelled) {
          setData(value);
          setLoadedAt(new Date());
          setError(null);
        }
      })
      .catch((caught: unknown) => {
        if (!isCancelled) {
          setError(caught instanceof ReportApiError ? caught.messageKey : "errorGeneric");
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [load, token, version]);

  return { data, loadedAt, error, isLoading: data === null && error === null, reload };
}
