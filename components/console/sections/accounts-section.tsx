"use client";

import { CreateStaffForm } from "@/components/panels/admin/create-staff-form";
import { AccountsList } from "@/components/panels/admin/accounts-list";
import { listAccounts } from "@/lib/admin/client-api";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { useStaff } from "../console-shell";
import { PageHeading } from "../page-heading";
import { useLoaded } from "../use-loaded";

/** Admin: add staff accounts, change roles, disable accounts. */
export function AccountsSection() {
  const { t } = useI18n();
  const { me, token } = useStaff();
  const { data, error, isLoading, reload } = useLoaded(listAccounts, token);
  return (
    <>
      <PageHeading title={t("consoleAccounts")} status={isLoading ? "loading" : null} error={error} />
      <CreateStaffForm token={token} onCreated={reload} />
      {data && <AccountsList accounts={data} selfEmail={me.email} token={token} onChanged={reload} />}
    </>
  );
}
