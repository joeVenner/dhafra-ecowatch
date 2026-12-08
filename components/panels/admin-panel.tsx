"use client";

import { useCallback, useEffect, useState } from "react";
import type { AccountEntry } from "@/lib/admin/accounts";
import { getOverview, listAccounts } from "@/lib/admin/client-api";
import type { OverviewResponse } from "@/lib/admin/overview";
import { ADMIN_ROLES } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import type { Me } from "@/lib/responders/client-api";
import { AccountsList } from "./admin/accounts-list";
import { ActivityFeed } from "./admin/activity-feed";
import { CreateStaffForm } from "./admin/create-staff-form";
import { OverviewTiles } from "./admin/overview-tiles";
import { PanelShell } from "./panel-shell";

type State =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: MessageKey }
  | { readonly kind: "ready"; readonly overview: OverviewResponse; readonly accounts: readonly AccountEntry[] };

function AdminContent({ me, token }: { readonly me: Me; readonly token: string }) {
  const { t } = useI18n();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    let isCancelled = false;
    Promise.all([getOverview(token), listAccounts(token)])
      .then(([overview, accounts]) => {
        if (!isCancelled) {
          setState({ kind: "ready", overview, accounts });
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
      <h1 className="text-3xl font-extrabold">{t("panelAdminTitle")}</h1>
      {state.kind === "loading" && <p role="status">{t("loading")}</p>}
      {state.kind === "error" && (
        <p role="alert" className="text-lg font-semibold">
          {t(state.message)}
        </p>
      )}
      {state.kind === "ready" && (
        <>
          <OverviewTiles totals={state.overview.totals} />
          <CreateStaffForm token={token} onCreated={refresh} />
          <AccountsList accounts={state.accounts} selfEmail={me.email} token={token} onChanged={refresh} />
          <ActivityFeed activity={state.overview.activity} />
        </>
      )}
    </>
  );
}

/** Admin panel: totals, staff accounts and the audit trail. */
export function AdminPanel() {
  return (
    <PanelShell allowed={ADMIN_ROLES} width="max-w-4xl">
      {(me, token) => <AdminContent me={me} token={token} />}
    </PanelShell>
  );
}
