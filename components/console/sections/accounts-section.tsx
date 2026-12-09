"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ROLE_LABEL_KEYS } from "@/components/auth/role-label";
import { Icon } from "@/components/nav/icons";
import { CreateStaffForm } from "@/components/panels/admin/create-staff-form";
import { AccountsList } from "@/components/panels/admin/accounts-list";
import {
  activeFilter,
  filterAccounts,
  filterOptions,
  keepChangedRows,
  ROLES_BY_POWER,
  sortAccounts,
  summariseAccounts,
  type AccountFilter,
} from "@/lib/admin/account-view";
import { listAccounts } from "@/lib/admin/client-api";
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
  // Rows changed since the last filter or search change stay put (see keepChangedRows).
  const [pinnedIds, setPinnedIds] = useState<ReadonlySet<string>>(new Set());
  const [frozenOrder, setFrozenOrder] = useState<readonly string[] | null>(null);
  const formId = useId();
  const searchId = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  // Opening the form puts the cursor in its first field.
  useEffect(() => {
    if (isAdding) {
      emailRef.current?.focus();
    }
  }, [isAdding]);
  const number = (value: number) => value.toLocaleString(language === "ar" ? "ar-AE" : "en-AE");

  const summary = useMemo(() => summariseAccounts(data ?? []), [data]);
  const sorted = useMemo(() => sortAccounts(data ?? [], me.email), [data, me.email]);
  const filterNow = activeFilter(summary, filter);
  const shown = useMemo(
    () => keepChangedRows(sorted, filterAccounts(sorted, filterNow, query), pinnedIds, frozenOrder),
    [sorted, filterNow, query, pinnedIds, frozenOrder],
  );

  const filterLabel = (value: AccountFilter): MessageKey => (value === "all" ? "accountsFilterAll" : value === "disabled" ? "statusDisabled" : ROLE_LABEL_KEYS[value]);
  const filters = filterOptions(summary);
  // Active accounts per role plus disabled ones add up to the total, like the filter buttons.
  const tiles: readonly { readonly label: MessageKey; readonly value: number }[] = [
    { label: "accountsSummaryTotal", value: summary.total },
    ...ROLES_BY_POWER.filter((role) => role !== "reporter" || summary.activeByRole.reporter > 0).map((role) => ({ label: ROLE_LABEL_KEYS[role], value: summary.activeByRole[role] })),
    { label: "statusDisabled", value: summary.disabled },
    { label: "accountsSummaryNever", value: summary.neverSignedIn },
  ];

  const unpin = () => {
    setPinnedIds(new Set());
    setFrozenOrder(null);
  };
  const handleChanged = (id: string) => {
    setPinnedIds((previous) => new Set(previous).add(id));
    setFrozenOrder((previous) => previous ?? shown.map((account) => account.id));
    reload();
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeading title={t("consoleAccounts")} status={isLoading ? "loading" : null} error={error} />
        {/* One stable name; aria-expanded says whether the form is open. */}
        <button type="button" aria-expanded={isAdding} aria-controls={formId} onClick={() => setIsAdding((value) => !value)} className={`btn ${isAdding ? "btn-secondary" : "btn-primary"}`}>
          <Icon name={isAdding ? "close" : "user"} className="h-4 w-4" />
          {t("accountsAddToggle")}
        </button>
      </div>

      {/* Kept mounted while closed, so the form keeps its state; closing hides the new password from view. */}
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
              <input id={searchId} type="search" dir="auto" autoComplete="off" value={query} onChange={(event) => {
                  setQuery(event.target.value);
                  unpin();
                }} className="field" />
            </div>
            <div role="group" aria-label={t("accountsFilterLabel")} className="flex flex-wrap gap-2">
              {filters.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={filterNow === option.value}
                  onClick={() => {
                    setFilter(option.value);
                    unpin();
                  }}
                  className={`btn btn-sm ${filterNow === option.value ? "btn-primary" : "btn-quiet ring-1 ring-line"}`}
                >
                  {t(filterLabel(option.value))} <span className="num opacity-80">{number(option.count)}</span>
                </button>
              ))}
            </div>
          </div>

          <AccountsList
            accounts={shown}
            selfEmail={me.email}
            token={token}
            onChanged={handleChanged}
            countText={t("accountsShowing", { shown: number(shown.length), total: number(summary.total) })}
            emptyText={summary.total === 0 ? t("accountsEmpty") : t("accountsNoMatch")}
          />
        </>
      )}
    </>
  );
}
