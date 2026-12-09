import { afterEach, describe, expect, it, vi } from "vitest";
import { parseDemoLogins } from "@/lib/auth/demo-logins";

const worker = { role: "responder", email: "tester.worker@example.com", password: "sk-test-pass-1" };
const admin = { role: "admin", email: "tester.admin@example.com", password: "sk-test-pass-2" };

describe("parseDemoLogins", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns none when unset or empty", () => {
    expect(parseDemoLogins(undefined)).toEqual([]);
    expect(parseDemoLogins("  ")).toEqual([]);
  });

  it("orders logins worker, worker admin, admin", () => {
    expect(parseDemoLogins(JSON.stringify([admin, worker])).map((login) => login.role)).toEqual(["responder", "admin"]);
  });

  it("keeps one login per role", () => {
    expect(parseDemoLogins(JSON.stringify([worker, { ...worker, email: "other@example.com" }]))).toHaveLength(1);
  });

  it("refuses bad JSON, unknown roles and short passwords without logging the value", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(parseDemoLogins("{not json")).toEqual([]);
    expect(parseDemoLogins(JSON.stringify([{ ...worker, role: "reporter" }]))).toEqual([]);
    expect(parseDemoLogins(JSON.stringify([{ ...worker, password: "short" }]))).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(3);
    expect(warn.mock.calls.flat().join(" ")).not.toContain("sk-test");
  });
});
