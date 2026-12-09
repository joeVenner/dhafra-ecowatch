import { describe, expect, it } from "vitest";
import { emailForViewer, isTestLogin, maskEmail } from "@/lib/admin/test-accounts";

describe("test login limits", () => {
  it("only trusts the exact server-side marker", () => {
    expect(isTestLogin({ test_login: true })).toBe(true);
    expect(isTestLogin({ test_login: "true" })).toBe(false);
    expect(isTestLogin({})).toBe(false);
    expect(isTestLogin(null)).toBe(false);
  });

  it("masks the local part of an email", () => {
    expect(maskEmail("someone@example.org")).toBe("s***@example.org");
    expect(maskEmail("no-at-sign")).toBe("***");
    expect(maskEmail("@example.org")).toBe("***");
  });

  it("shows real admins every email and test admins only the test logins", () => {
    const visibleEmails = new Set(["tester.admin@example.com"]);
    expect(emailForViewer("owner@example.org", { isTestLogin: false, visibleEmails })).toBe("owner@example.org");
    expect(emailForViewer("owner@example.org", { isTestLogin: true, visibleEmails })).toBe("o***@example.org");
    expect(emailForViewer("Tester.Admin@example.com", { isTestLogin: true, visibleEmails })).toBe("Tester.Admin@example.com");
    expect(emailForViewer(null, { isTestLogin: true, visibleEmails })).toBeNull();
  });
});
