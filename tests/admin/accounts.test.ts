import { randomFillSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  changeAccountSchema,
  changeOutcome,
  createAccountSchema,
  generateTemporaryPassword,
  MIN_PASSWORD_LENGTH,
  toAccountEntries,
} from "@/lib/admin/accounts";
import { toActivity } from "@/lib/admin/overview";

describe("createAccountSchema", () => {
  const valid = { email: "  Worker@Example.TEST ", password: "x".repeat(MIN_PASSWORD_LENGTH), role: "responder" };

  it("normalises the email and accepts staff roles", () => {
    expect(createAccountSchema.parse(valid)).toMatchObject({ email: "worker@example.test", role: "responder" });
    for (const role of ["supervisor", "admin"]) expect(createAccountSchema.safeParse({ ...valid, role }).success).toBe(true);
  });

  it("refuses the reporter role, short or overlong passwords, bad emails and extra fields", () => {
    expect(createAccountSchema.safeParse({ ...valid, role: "reporter" }).success).toBe(false);
    expect(createAccountSchema.safeParse({ ...valid, password: "x".repeat(MIN_PASSWORD_LENGTH - 1) }).success).toBe(false);
    expect(createAccountSchema.safeParse({ ...valid, password: "x".repeat(73) }).success).toBe(false);
    // 30 Arabic letters are 60 bytes (fine); 40 are 80 bytes (over bcrypt's 72).
    expect(createAccountSchema.safeParse({ ...valid, password: "ب".repeat(30) }).success).toBe(true);
    expect(createAccountSchema.safeParse({ ...valid, password: "ب".repeat(40) }).success).toBe(false);
    expect(createAccountSchema.safeParse({ ...valid, email: "not-an-email" }).success).toBe(false);
    expect(createAccountSchema.safeParse({ ...valid, isDisabled: true }).success).toBe(false);
  });
});

describe("changeAccountSchema", () => {
  it("needs at least one change and only known roles", () => {
    expect(changeAccountSchema.safeParse({}).success).toBe(false);
    expect(changeAccountSchema.safeParse({ role: "superuser" }).success).toBe(false);
    expect(changeAccountSchema.safeParse({ role: "reporter" }).success).toBe(true);
    expect(changeAccountSchema.safeParse({ isDisabled: true }).success).toBe(true);
  });
});

describe("changeOutcome", () => {
  it("maps every database result and fails loudly on anything else", () => {
    expect(changeOutcome("ok")).toEqual({ ok: true });
    expect(changeOutcome("self")).toMatchObject({ code: "forbidden", detail: "cannot_change_self" });
    expect(changeOutcome("last_admin")).toMatchObject({ code: "conflict", detail: "last_admin" });
    expect(changeOutcome("not_found")).toMatchObject({ code: "not_found" });
    expect(changeOutcome("invalid_role")).toMatchObject({ code: "invalid_request" });
    expect(changeOutcome("forbidden")).toMatchObject({ code: "forbidden", detail: "not_admin" });
    expect(changeOutcome("anonymous_subject")).toMatchObject({ code: "conflict", detail: "anonymous_subject" });
    expect(changeOutcome("not_provisioned")).toMatchObject({ code: "conflict", detail: "not_provisioned" });
    expect(() => changeOutcome(null)).toThrow(/Unexpected/);
  });
});

describe("toAccountEntries", () => {
  it("maps rows and drops rows with unknown roles", () => {
    const row = { id: "a", email: "a@x.test", role: "admin", nickname: null, is_disabled: false, points: 0, created_at: "2026-12-08T10:00:00Z", last_sign_in_at: null };
    expect(toAccountEntries([row, { ...row, id: "b", role: "root" }])).toEqual([
      { id: "a", email: "a@x.test", role: "admin", nickname: null, isDisabled: false, points: 0, createdAt: "2026-12-08T10:00:00Z", lastSignInAt: null },
    ]);
  });
});

describe("generateTemporaryPassword", () => {
  it("is long enough, unambiguous and different each time", () => {
    const random = (array: Uint8Array) => randomFillSync(array);
    const first = generateTemporaryPassword(random);
    expect(first).toHaveLength(16);
    expect(first.length).toBeGreaterThanOrEqual(MIN_PASSWORD_LENGTH);
    expect(first).not.toMatch(/[0O1lI]/);
    expect(generateTemporaryPassword(random)).not.toBe(first);
  });
});

describe("toActivity", () => {
  const base = { spot_id: null, actor_id: "admin-1", subject_id: "worker-1", created_at: "2026-12-08T10:00:00Z" };
  const emails = new Map<string, string | null>([["admin-1", "boss@x.test"], ["worker-1", "w@x.test"]]);

  it("classifies role, account and spot changes and strips the prefixes", () => {
    const entries = toActivity(
      [
        { ...base, id: 3, from_status: "role:reporter", to_status: "role:responder" },
        { ...base, id: 2, from_status: "account:active", to_status: "account:disabled" },
        { ...base, id: 1, spot_id: "s", subject_id: null, actor_id: "anon", from_status: "open", to_status: "claimed" },
        { ...base, id: 0, spot_id: "s", from_status: "assign:none", to_status: "assign:worker-1" },
      ],
      emails,
    );
    expect(entries.map((entry) => [entry.kind, entry.from, entry.to])).toEqual([
      ["role", "reporter", "responder"],
      ["account", "active", "disabled"],
      ["spot", "open", "claimed"],
      ["assign", "none", "worker-1"],
    ]);
    expect(entries[0]).toMatchObject({ actorEmail: "boss@x.test", subjectEmail: "w@x.test", hasSpot: false });
    expect(entries[2]).toMatchObject({ actorEmail: null, subjectEmail: null, hasSpot: true });
  });
});
