"use client";

import { Worklist } from "@/components/responder/worklist";
import { WORKER_ROLES } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { PanelShell } from "./panel-shell";
import { MyStats } from "./work/my-stats";

/** Worker panel: my numbers, then the worklist (my claims, then spots assigned to me, then the rest). */
export function WorkPanel() {
  const { t } = useI18n();
  return (
    <PanelShell allowed={WORKER_ROLES}>
      {(_me, token) => (
        <>
          <h1 className="text-3xl font-extrabold">{t("panelWorkTitle")}</h1>
          <MyStats token={token} />
          <Worklist />
        </>
      )}
    </PanelShell>
  );
}
