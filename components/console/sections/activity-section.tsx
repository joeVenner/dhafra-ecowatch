"use client";

import { ActivityFeed } from "@/components/panels/admin/activity-feed";
import { getOverview } from "@/lib/admin/client-api";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { useStaff } from "../console-shell";
import { PageHeading } from "../page-heading";
import { useLoaded } from "../use-loaded";

/** Admin: the audit trail (roles, accounts, assignments, spot status changes). */
export function ActivitySection() {
  const { t } = useI18n();
  const { token } = useStaff();
  const { data, error, isLoading } = useLoaded(getOverview, token);
  return (
    <>
      <PageHeading title={t("consoleActivity")} lead={t("consoleActivityLead")} status={isLoading ? "loading" : null} error={error} />
      {data && <ActivityFeed activity={data.activity} />}
    </>
  );
}
