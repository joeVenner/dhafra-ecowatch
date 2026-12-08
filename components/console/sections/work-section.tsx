"use client";

import { MyStats } from "@/components/panels/work/my-stats";
import { Worklist } from "@/components/responder/worklist";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { useStaff } from "../console-shell";

/** Worker: my numbers, then the worklist (my claims, then spots assigned to me, then the rest). */
export function WorkSection() {
  const { t } = useI18n();
  const { token } = useStaff();
  return (
    <>
      <h1 className="text-3xl font-extrabold">{t("panelWorkTitle")}</h1>
      <MyStats token={token} />
      <Worklist headingLevel={2} />
    </>
  );
}
