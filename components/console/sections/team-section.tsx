"use client";

import { TeamList } from "@/components/panels/supervise/team-list";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { PageHeading } from "../page-heading";
import { useSupervise } from "./use-supervise";

/** Worker admin: each worker's assigned, in-progress and cleaned-this-week counts. */
export function TeamSection() {
  const { t } = useI18n();
  const { data, error, isLoading } = useSupervise();
  return (
    <>
      <PageHeading title={t("consoleTeam")} lead={t("consoleTeamLead")} status={isLoading ? "loading" : null} error={error} />
      {data && <TeamList team={data.team} />}
    </>
  );
}
