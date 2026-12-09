import type { AccountEntry } from "@/lib/admin/accounts";
import type { Role } from "@/lib/auth/roles";

/** What the list shows: everyone, one role, or disabled accounts only. */
export type AccountFilter = "all" | "disabled" | Role;

/**
 * Counts that add up: active accounts per role plus disabled ones make the total, and the
 * tiles and filter buttons use the same numbers (code review 2026-12-09).
 */
export interface AccountSummary {
  readonly total: number;
  readonly disabled: number;
  /** Active accounts that have never signed in. */
  readonly neverSignedIn: number;
  readonly activeByRole: Readonly<Record<Role, number>>;
}

/** Most powerful first, so admins see who else can change accounts at the top. */
export const ROLES_BY_POWER: readonly Role[] = ["admin", "supervisor", "responder", "reporter"];

export function summariseAccounts(accounts: readonly AccountEntry[]): AccountSummary {
  const activeByRole: Record<Role, number> = { reporter: 0, responder: 0, supervisor: 0, admin: 0 };
  for (const account of accounts) {
    if (!account.isDisabled) {
      activeByRole[account.role] += 1;
    }
  }
  return {
    total: accounts.length,
    disabled: accounts.filter((account) => account.isDisabled).length,
    neverSignedIn: accounts.filter((account) => account.lastSignInAt === null && !account.isDisabled).length,
    activeByRole,
  };
}

/** The filters worth offering: All, each role with active accounts, and Disabled when any exist. */
export function filterOptions(summary: AccountSummary): readonly { readonly value: AccountFilter; readonly count: number }[] {
  return [
    { value: "all", count: summary.total },
    ...ROLES_BY_POWER.filter((role) => summary.activeByRole[role] > 0).map((role) => ({ value: role, count: summary.activeByRole[role] })),
    ...(summary.disabled > 0 ? [{ value: "disabled" as const, count: summary.disabled }] : []),
  ];
}

/** A filter whose button has gone (its last account changed) falls back to All. */
export function activeFilter(summary: AccountSummary, filter: AccountFilter): AccountFilter {
  return filterOptions(summary).some((option) => option.value === filter) ? filter : "all";
}

/**
 * Rows changed since the filter or search last changed stay visible and in place, so their
 * confirmation or warning is not lost when the change moves them out of the list.
 */
export function keepChangedRows(
  sorted: readonly AccountEntry[],
  visible: readonly AccountEntry[],
  pinnedIds: ReadonlySet<string>,
  frozenOrder: readonly string[] | null,
): AccountEntry[] {
  const visibleIds = new Set(visible.map((account) => account.id));
  const rows = sorted.filter((account) => visibleIds.has(account.id) || pinnedIds.has(account.id));
  if (!frozenOrder) {
    return rows;
  }
  const place = new Map(frozenOrder.map((id, index) => [id, index]));
  return rows.sort((a, b) => (place.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (place.get(b.id) ?? Number.MAX_SAFE_INTEGER));
}

/**
 * Your own account first, then active before disabled, then by role and email. A pure sort,
 * so the order never jumps between refreshes.
 */
export function sortAccounts(accounts: readonly AccountEntry[], selfEmail: string | null): AccountEntry[] {
  const self = selfEmail?.toLowerCase() ?? null;
  const isSelf = (account: AccountEntry) => self !== null && account.email?.toLowerCase() === self;
  return [...accounts].sort(
    (a, b) =>
      Number(isSelf(b)) - Number(isSelf(a)) ||
      Number(a.isDisabled) - Number(b.isDisabled) ||
      ROLES_BY_POWER.indexOf(a.role) - ROLES_BY_POWER.indexOf(b.role) ||
      (a.email ?? "").localeCompare(b.email ?? "", "en"),
  );
}

/** Matches the filter and, case-insensitively, the email or name. */
export function filterAccounts(accounts: readonly AccountEntry[], filter: AccountFilter, query: string): AccountEntry[] {
  const needle = query.trim().toLowerCase();
  return accounts.filter((account) => {
    const isInFilter = filter === "all" ? true : filter === "disabled" ? account.isDisabled : account.role === filter && !account.isDisabled;
    if (!isInFilter) {
      return false;
    }
    return needle === "" || (account.email ?? "").toLowerCase().includes(needle) || (account.nickname ?? "").toLowerCase().includes(needle);
  });
}
