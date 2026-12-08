import { describe, expect, it } from "vitest";
import { saveAccountFailure, saveAccountSchema } from "@/lib/me/account";

describe("saveAccountSchema", () => {
  const valid = { email: "  Sara@Example.TEST ", password: "ten-chars!" };

  it("accepts exactly 72 ASCII characters", () => {
    expect(saveAccountSchema.safeParse({ ...valid, password: "x".repeat(72) }).success).toBe(true);
  });

  it("normalises the email and accepts a 10-character password", () => {
    expect(saveAccountSchema.parse(valid)).toEqual({ email: "sara@example.test", password: "ten-chars!" });
  });

  it.each([
    ["a short password", { ...valid, password: "nine-char" }],
    ["a password over 72 bytes", { ...valid, password: "ب".repeat(40) }],
    ["a bad email", { ...valid, email: "not-an-email" }],
    ["extra fields", { ...valid, role: "admin" }],
    ["an email over 254 characters", { ...valid, email: `${"a".repeat(250)}@x.test` }],
    ["73 ASCII characters", { ...valid, password: "x".repeat(73) }],
  ])("refuses %s", (_label, input) => {
    expect(saveAccountSchema.safeParse(input).success).toBe(false);
  });
});

describe("saveAccountFailure", () => {
  it.each([
    [{ code: "email_exists", status: 422 }, "email_taken"],
    [{ code: "weak_password", status: 422 }, "weak_password"],
    [{ code: "user_already_exists" }, "email_taken"],
    [{ status: 429 }, "rate_limited"],
    [{ code: "over_email_send_rate_limit" }, "rate_limited"],
    [{ code: "something_else", status: 500 }, "failed"],
  ] as const)("maps %o to %s", (error, failure) => {
    expect(saveAccountFailure(error)).toBe(failure);
  });
});
