"use client";

import { useCallback, useState } from "react";
import type { MessageKey } from "@/lib/i18n/messages";
import { getSupervise } from "@/lib/supervise/client-api";
import { useStaff } from "../console-shell";
import { useLoaded } from "../use-loaded";

/** Worker admin data (review queue, spots to assign, team) shared by three console pages. */
export function useSupervise() {
  const { token } = useStaff();
  const loaded = useLoaded(getSupervise, token);
  const [announcement, setAnnouncement] = useState<MessageKey | null>(null);
  const { reload } = loaded;
  const handleChanged = useCallback(
    (message: MessageKey | null) => {
      setAnnouncement(message);
      reload();
    },
    [reload],
  );
  return { ...loaded, token, announcement, handleChanged };
}
