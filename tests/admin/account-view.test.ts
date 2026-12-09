import { describe, expect, it } from "vitest";
import { activeFilter, filterAccounts, filterOptions, keepChangedRows, sortAccounts, summariseAccounts } from "@/lib/admin/account-view";
import type { AccountEntry } from "@/lib/admin/accounts";

function account(email: string, overrides: Partial<AccountEntry> = {}): AccountEntry {
  return { id: email, email, role: "responder", nickname: null, isDisabled: false, points: 0, createdAt: "2026-12-01T00:00:00Z", lastSignInAt: null, ...overrides };
}

const accounts = [
  account("zed@example.test", { isDisabled: true }),
  account("amal@example.test", { nickname: "Amal" }),
  account("boss@example.test", { role: "admin", lastSignInAt: "2026-12-09T00:00:00Z" }),
  account("me@example.test", { role: "supervisor", lastSignInAt: "2026-12-09T00:00:00Z" }),
];

describe("account view", () => {
  it("summarises roles, disabled and never-signed-in accounts", () => {
    const summary = summariseAccounts(accounts);
    expect(summary).toEqual({ total: 4, disabled: 1, neverSignedIn: 1, activeByRole: { reporter: 0, responder: 1, supervisor: 1, admin: 1 } });
    // The filter buttons partition the total.
    const options = filterOptions(summary);
    expect(options.map((option) => option.value)).toEqual(["all", "admin", "supervisor", "responder", "disabled"]);
    expect(options.slice(1).reduce((sum, option) => sum + option.count, 0)).toBe(summary.total);
  });

  it("puts you first, disabled last, and orders by role", () => {
    expect(sortAccounts(accounts, "ME@example.test").map((entry) => entry.email)).toEqual(["me@example.test", "boss@example.test", "amal@example.test", "zed@example.test"]);
  });

  it("filters by role, status and a search on email or name", () => {
    expect(filterAccounts(accounts, "responder", "").map((entry) => entry.email)).toEqual(["amal@example.test"]);
    expect(filterAccounts(accounts, "disabled", "").map((entry) => entry.email)).toEqual(["zed@example.test"]);
    expect(filterAccounts(accounts, "all", " amal ").map((entry) => entry.email)).toEqual(["amal@example.test"]);
    expect(filterAccounts(accounts, "all", "BOSS")).toHaveLength(1);
    expect(filterAccounts([], "all", "x")).toEqual([]);
  });

  it("falls back to All when the chosen filter has no accounts left", () => {
    const summary = summariseAccounts(accounts.filter((entry) => !entry.isDisabled));
    expect(activeFilter(summary, "disabled")).toBe("all");
    expect(activeFilter(summary, "admin")).toBe("admin");
  });

  it("keeps a changed row visible and in place until the filter changes", () => {
    const sorted = sortAccounts(accounts, null);
    const frozen = sorted.map((entry) => entry.id);
    // amal was just disabled: the new sort puts it last and the Worker filter drops it.
    const after = sortAccounts(accounts.map((entry) => (entry.email === "amal@example.test" ? { ...entry, isDisabled: true } : entry)), null);
    const shown = keepChangedRows(after, filterAccounts(after, "responder", ""), new Set(["amal@example.test"]), frozen);
    expect(shown.map((entry) => entry.email)).toEqual(["amal@example.test"]);
    expect(keepChangedRows(after, after, new Set(), null).map((entry) => entry.email)).toEqual(after.map((entry) => entry.email));
  });
});
