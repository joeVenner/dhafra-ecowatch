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
import type { Role } from "@/lib/auth/roles";
import { useStaff } from "../console-shell";

/** Bar and legend colours per role; the legend always names the role and its count. */
const ROLE_BAR_COLOURS: Readonly<Record<Role, string>> = {
  admin: "bg-ink",
  supervisor: "bg-dune",
  responder: "bg-leaf",
  reporter: "bg-line-strong",
};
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
  const roleParts = ROLES_BY_POWER.filter((role) => role !== "reporter" || summary.activeByRole.reporter > 0).map((role) => ({
    role,
    label: ROLE_LABEL_KEYS[role],
    value: summary.activeByRole[role],
  }));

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
        <PageHeading title={t("consoleAccounts")} lead={t("consoleAccountsLead")} status={isLoading ? "loading" : null} error={error} />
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
          {/* One summary card: the total, a bar of who has which role (labelled, never colour alone), and two watch-outs. */}
          <section aria-label={t("accountsSummaryLabel")} className="card grid gap-5 p-5 md:grid-cols-[auto_1fr_auto] md:items-center md:gap-8">
            <div className="flex items-baseline gap-2">
              <span className="text-5xl font-extrabold num">{number(summary.total)}</span>
              <span className="text-sm font-semibold text-muted">{t("accountsSummaryTotal")}</span>
            </div>
            <div className="flex flex-col gap-3">
              <div aria-hidden="true" className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-line/60">
                {roleParts
                  .filter((part) => part.value > 0)
                  .map((part) => (
                    <span key={part.role} className={`h-full ${ROLE_BAR_COLOURS[part.role]}`} style={{ flexGrow: part.value }} />
                  ))}
              </div>
              <dl className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                {roleParts.map((part) => (
                  <div key={part.role} className="flex items-center gap-1.5">
                    <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${ROLE_BAR_COLOURS[part.role]}`} />
                    <dt className="text-muted">{t(part.label)}</dt>
                    <dd className="font-bold num">{number(part.value)}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <dl className="flex gap-6 border-line max-md:border-t max-md:pt-4 md:border-s md:ps-8">
              <div className="flex flex-col">
                <dt className="text-sm text-muted">{t("accountsSummaryNever")}</dt>
                <dd className="text-2xl font-extrabold num">{number(summary.neverSignedIn)}</dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-sm text-muted">{t("statusDisabled")}</dt>
                <dd className={`text-2xl font-extrabold num ${summary.disabled > 0 ? "text-danger" : ""}`}>{number(summary.disabled)}</dd>
              </div>
            </dl>
          </section>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
            <div className="flex flex-col gap-1 lg:w-80">
              <label htmlFor={searchId} className="text-sm font-semibold">
                {t("accountsSearchLabel")}
              </label>
              <div className="relative">
                <Icon name="search" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input id={searchId} type="search" dir="auto" autoComplete="off" value={query} onChange={(event) => {
                    setQuery(event.target.value);
                    unpin();
                  }} className="field ps-9" />
              </div>
            </div>
            <div role="group" aria-label={t("accountsFilterLabel")} className="flex flex-wrap gap-1.5 lg:ms-auto">
              {filters.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={filterNow === option.value}
                  onClick={() => {
                    setFilter(option.value);
                    unpin();
                  }}
                  className={`btn btn-sm ${filterNow === option.value ? "btn-primary" : "btn-quiet bg-paper ring-1 ring-line"}`}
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
