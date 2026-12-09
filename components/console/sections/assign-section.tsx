"use client";

import { SpotsToAssign } from "@/components/panels/supervise/spots-to-assign";
import { WorkloadBoard } from "@/components/panels/supervise/workload-board";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { PageHeading } from "../page-heading";
import { useSupervise } from "./use-supervise";

/** Worker admin: the team's load at a glance, then open spots (unassigned first), each with a worker picker and an AI suggestion. */
export function AssignSection() {
  const { t } = useI18n();
  const { data, loadedAt, error, isLoading, token, announcement, handleChanged } = useSupervise();
  return (
    <>
      <PageHeading title={t("consoleAssign")} lead={t("consoleAssignLead")} status={isLoading ? "loading" : announcement} error={error} />
      {data && (
        <>
          <WorkloadBoard team={data.team} />
          <SpotsToAssign spots={data.spots} team={data.team} token={token} now={loadedAt} onChanged={handleChanged} />
        </>
      )}
    </>
  );
}
