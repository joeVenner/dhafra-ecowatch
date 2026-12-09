import type { AccountEntry } from "@/lib/admin/accounts";
import { ROLES, type Role } from "@/lib/auth/roles";

/** What the list shows: everyone, one role, or disabled accounts only. */
export type AccountFilter = "all" | "disabled" | Role;

export interface AccountSummary {
  readonly total: number;
  readonly disabled: number;
  readonly neverSignedIn: number;
  readonly byRole: Readonly<Record<Role, number>>;
}

/** Most powerful first, so admins see who else can change accounts at the top. */
const ROLE_ORDER: Readonly<Record<Role, number>> = { admin: 0, supervisor: 1, responder: 2, reporter: 3 };

export function summariseAccounts(accounts: readonly AccountEntry[]): AccountSummary {
  const byRole = Object.fromEntries(ROLES.map((role) => [role, 0])) as Record<Role, number>;
  for (const account of accounts) {
    byRole[account.role] += 1;
  }
  return {
    total: accounts.length,
    disabled: accounts.filter((account) => account.isDisabled).length,
    neverSignedIn: accounts.filter((account) => account.lastSignInAt === null && !account.isDisabled).length,
    byRole,
  };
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
      ROLE_ORDER[a.role] - ROLE_ORDER[b.role] ||
      (a.email ?? "").localeCompare(b.email ?? ""),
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
