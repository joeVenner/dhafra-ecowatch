"use client";

import { Worklist } from "@/components/responder/worklist";
import { WORKER_ROLES } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { PanelShell } from "./panel-shell";

/** Worker panel: the clean-up list (assignments and stats arrive in task A6). */
export function WorkPanel() {
  const { t } = useI18n();
  return (
    <PanelShell allowed={WORKER_ROLES}>
      {() => (
        <>
          <h1 className="text-3xl font-extrabold">{t("panelWorkTitle")}</h1>
          <Worklist />
        </>
      )}
    </PanelShell>
  );
}
