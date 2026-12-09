import { describe, expect, it } from "vitest";
import { filterAccounts, sortAccounts, summariseAccounts } from "@/lib/admin/account-view";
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
    expect(summariseAccounts(accounts)).toEqual({ total: 4, disabled: 1, neverSignedIn: 1, byRole: { reporter: 0, responder: 2, supervisor: 1, admin: 1 } });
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
});
