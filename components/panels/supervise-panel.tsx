"use client";

import { useCallback, useEffect, useState } from "react";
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

type State =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: MessageKey }
  | { readonly kind: "ready"; readonly data: SuperviseResponse; readonly loadedAt: Date };

function SuperviseContent({ token }: { readonly token: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    let isCancelled = false;
    getSupervise(token)
      .then((data) => {
        if (!isCancelled) {
          setState({ kind: "ready", data, loadedAt: new Date() });
        }
      })
      .catch((error: unknown) => {
        if (!isCancelled) {
          setState({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [token, version]);

  return (
    <>
      <h1 className="text-3xl font-extrabold">{t("panelSuperviseTitle")}</h1>
      {state.kind === "loading" && <p role="status">{t("loading")}</p>}
      {state.kind === "error" && (
        <p role="alert" className="text-lg font-semibold">
          {t(state.message)}
        </p>
      )}
      {state.kind === "ready" && (
        <>
          <ReviewQueue items={state.data.review} token={token} now={state.loadedAt} onChanged={refresh} />
          <SpotsToAssign spots={state.data.spots} team={state.data.team} token={token} now={state.loadedAt} onChanged={refresh} />
          <TeamList team={state.data.team} />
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
