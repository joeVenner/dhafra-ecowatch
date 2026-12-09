"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ROLE_LABEL_KEYS } from "@/components/auth/role-label";
import { Icon } from "@/components/nav/icons";
import { CreateStaffForm } from "@/components/panels/admin/create-staff-form";
import { AccountsList } from "@/components/panels/admin/accounts-list";
import { filterAccounts, sortAccounts, summariseAccounts, type AccountFilter } from "@/lib/admin/account-view";
import { listAccounts } from "@/lib/admin/client-api";
import { ROLES } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { useStaff } from "../console-shell";
import { PageHeading } from "../page-heading";
import { useLoaded } from "../use-loaded";

/**
 * Admin: who has access at a glance, then find, add, re-role or disable accounts.
 * Sorting and filtering are pure (lib/admin/account-view.ts); the server stays the authority.
 */
export function AccountsSection() {
  const { t, language } = useI18n();
  const { me, token } = useStaff();
  const { data, error, isLoading, reload } = useLoaded(listAccounts, token);
  const [filter, setFilter] = useState<AccountFilter>("all");
  const [query, setQuery] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const formId = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  // Opening the form puts the cursor in its first field.
  useEffect(() => {
    if (isAdding) {
      emailRef.current?.focus();
    }
  }, [isAdding]);
  const searchId = useId();
  const number = (value: number) => value.toLocaleString(language === "ar" ? "ar-AE" : "en-AE");

  const summary = useMemo(() => summariseAccounts(data ?? []), [data]);
  const sorted = useMemo(() => sortAccounts(data ?? [], me.email), [data, me.email]);
  const shown = useMemo(() => filterAccounts(sorted, filter, query), [sorted, filter, query]);

  // Only roles that exist are offered as filters, plus "Disabled" when anyone is.
  const filters: readonly { readonly value: AccountFilter; readonly label: MessageKey; readonly count: number }[] = [
    { value: "all", label: "accountsFilterAll", count: summary.total },
    ...[...ROLES]
      .reverse()
      .filter((role) => summary.byRole[role] > 0)
      .map((role) => ({ value: role, label: ROLE_LABEL_KEYS[role], count: (data ?? []).filter((entry) => entry.role === role && !entry.isDisabled).length })),
    ...(summary.disabled > 0 ? [{ value: "disabled" as const, label: "statusDisabled" as const, count: summary.disabled }] : []),
  ];

  const tiles: readonly { readonly label: MessageKey; readonly value: number }[] = [
    { label: "accountsSummaryTotal", value: summary.total },
    // Every role that has accounts, so the tiles add up to the total.
    ...[...ROLES].reverse().filter((role) => role !== "reporter" || summary.byRole.reporter > 0).map((role) => ({ label: ROLE_LABEL_KEYS[role], value: summary.byRole[role] })),
    { label: "statusDisabled", value: summary.disabled },
    { label: "accountsSummaryNever", value: summary.neverSignedIn },
  ];

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeading title={t("consoleAccounts")} status={isLoading ? "loading" : null} error={error} />
        <button type="button" aria-expanded={isAdding} aria-controls={formId} onClick={() => setIsAdding((value) => !value)} className={`btn ${isAdding ? "btn-secondary" : "btn-primary"}`}>
          <Icon name={isAdding ? "close" : "user"} className="h-4 w-4" />
          {isAdding ? t("accountsAddClose") : t("accountsAddToggle")}
        </button>
      </div>

      {/* Kept in the page while closed, so the new password stays readable after creating. */}
      <div id={formId} hidden={!isAdding}>
        <CreateStaffForm token={token} onCreated={reload} emailRef={emailRef} />
      </div>

      {data && (
        <>
          <section aria-label={t("accountsSummaryLabel")}>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {tiles.map((tile) => (
                <div key={tile.label} className="rounded-xl bg-paper p-3 ring-1 ring-line">
                  <dt className="text-sm text-muted">{t(tile.label)}</dt>
                  <dd className="text-2xl font-extrabold num">{number(tile.value)}</dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="flex flex-col gap-3 rounded-2xl bg-sand-deep/50 p-3 ring-1 ring-line">
            <div className="flex flex-col gap-1">
              <label htmlFor={searchId} className="text-sm font-semibold">
                {t("accountsSearchLabel")}
              </label>
              <input id={searchId} type="search" dir="auto" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} className="field" />
            </div>
            <div role="group" aria-label={t("accountsFilterLabel")} className="flex flex-wrap gap-2">
              {filters.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={filter === option.value}
                  onClick={() => setFilter(option.value)}
                  className={`btn btn-sm ${filter === option.value ? "btn-primary" : "btn-quiet ring-1 ring-line"}`}
                >
                  {t(option.label)} <span className="num opacity-80">{number(option.count)}</span>
                </button>
              ))}
            </div>
          </div>

          <AccountsList
            accounts={shown}
            selfEmail={me.email}
            token={token}
            onChanged={reload}
            countText={t("accountsShowing", { shown: number(shown.length), total: number(summary.total) })}
            emptyText={summary.total === 0 ? t("accountsEmpty") : t("accountsNoMatch")}
          />
        </>
      )}
    </>
  );
}
