"use client";

import { REVIEW_ROLES } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { PanelShell } from "./panel-shell";

/** Panel frame for this role; the panel content is added in follow-up changes. */
export function SupervisePanel() {
  const { t } = useI18n();
  return <PanelShell allowed={REVIEW_ROLES}>{() => <h1 className="text-3xl font-extrabold">{t("panelSuperviseTitle")}</h1>}</PanelShell>;
}
