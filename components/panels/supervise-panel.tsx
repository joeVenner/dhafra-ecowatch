"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { REVIEW_ROLES } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { getSupervise } from "@/lib/supervise/client-api";
import type { SuperviseResponse } from "@/lib/supervise/supervise";
import { PanelShell } from "./panel-shell";
import { ReviewQueue } from "./supervise/review-queue";
import { SpotsToAssign } from "./supervise/spots-to-assign";
import { TeamList } from "./supervise/team-list";

interface Loaded {
  readonly data: SuperviseResponse;
  readonly loadedAt: Date;
}

function SuperviseContent({ token }: { readonly token: string }) {
  const { t } = useI18n();
  // The last good data stays on screen if a refresh fails, so nobody loses their place.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<MessageKey | null>(null);
  const [announcement, setAnnouncement] = useState<MessageKey | null>(null);
  const [version, setVersion] = useState(0);
  const reviewHeading = useRef<HTMLHeadingElement>(null);

  const handleChanged = useCallback((message: MessageKey | null) => {
    setAnnouncement(message);
    setVersion((value) => value + 1);
  }, []);
  const handleReviewed = useCallback(
    (message: MessageKey | null) => {
      handleChanged(message);
      reviewHeading.current?.focus();
    },
    [handleChanged],
  );

  useEffect(() => {
    let isCancelled = false;
    getSupervise(token)
      .then((data) => {
        if (!isCancelled) {
          setLoaded({ data, loadedAt: new Date() });
          setLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (!isCancelled) {
          setLoadError(error instanceof ReportApiError ? error.messageKey : "errorGeneric");
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [token, version]);

  return (
    <>
      <h1 className="text-3xl font-extrabold">{t("panelSuperviseTitle")}</h1>
      {/* One live region for the panel: rows can disappear after a change, this cannot. */}
      {/* Grouped so the two (usually empty) live regions take almost no room under the title. */}
      <div className="-mt-4 flex flex-col">
        <p role="status" className="font-semibold">
          {loaded === null && loadError === null ? t("loading") : announcement ? t(announcement) : null}
        </p>
        <p role="alert" className="font-semibold text-danger">
          {loadError ? t(loadError) : null}
        </p>
      </div>
      {loaded && (
        <>
          <ReviewQueue items={loaded.data.review} token={token} now={loaded.loadedAt} onChanged={handleReviewed} headingRef={reviewHeading} />
          <SpotsToAssign spots={loaded.data.spots} team={loaded.data.team} token={token} now={loaded.loadedAt} onChanged={handleChanged} />
          <TeamList team={loaded.data.team} />
        </>
      )}
    </>
  );
}

/** Worker admin panel: review queue, spot assignment and team workload. */
export function SupervisePanel() {
  return (
    <PanelShell allowed={REVIEW_ROLES} width="max-w-4xl">
      {(_me, token) => <SuperviseContent token={token} />}
    </PanelShell>
  );
}
