"use client";

import { MissionPlanner } from "@/components/panels/work/mission-planner";
import { MyStats } from "@/components/panels/work/my-stats";
import { Worklist } from "@/components/responder/worklist";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { useStaff } from "../console-shell";

/** Worker: my numbers, the run planner, then the worklist (my claims, then spots assigned to me, then the rest). */
export function WorkSection() {
  const { t } = useI18n();
  const { token } = useStaff();
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-extrabold">{t("panelWorkTitle")}</h1>
        <p className="max-w-prose text-base text-ink/75">{t("consoleWorkLead")}</p>
      </div>
      <MyStats token={token} />
      <MissionPlanner token={token} />
      <Worklist headingLevel={2} />
    </>
  );
}
