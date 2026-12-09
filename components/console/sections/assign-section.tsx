"use client";

import { SpotsToAssign } from "@/components/panels/supervise/spots-to-assign";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { PageHeading } from "../page-heading";
import { useSupervise } from "./use-supervise";

/** Worker admin: open spots, unassigned first, each with a worker picker. */
export function AssignSection() {
  const { t } = useI18n();
  const { data, loadedAt, error, isLoading, token, announcement, handleChanged } = useSupervise();
  return (
    <>
      <PageHeading title={t("consoleAssign")} lead={t("consoleAssignLead")} status={isLoading ? "loading" : announcement} error={error} />
      {data && <SpotsToAssign spots={data.spots} team={data.team} token={token} now={loadedAt} onChanged={handleChanged} />}
    </>
  );
}
