import { describe, expect, it } from "vitest";
import { inviteCodeMatches, isInviteCodeStrong, redeemBodySchema } from "@/lib/responders/invite";

describe("inviteCodeMatches", () => {
  it("accepts the configured code, ignoring outer spaces", () => {
    expect(inviteCodeMatches(" desert-42-camel ", "desert-42-camel")).toBe(true);
  });

  it("rejects a wrong or differently cased code", () => {
    expect(inviteCodeMatches("desert-41-camel", "desert-42-camel")).toBe(false);
    expect(inviteCodeMatches("DESERT-42-CAMEL", "desert-42-camel")).toBe(false);
    expect(inviteCodeMatches("", "desert-42-camel")).toBe(false);
  });

  it("never matches when no code is configured", () => {
    expect(inviteCodeMatches("", "")).toBe(false);
    expect(inviteCodeMatches("anything", "  ")).toBe(false);
  });

  it("refuses short configured codes, even when they match", () => {
    expect(isInviteCodeStrong("short-code1")).toBe(false);
    expect(isInviteCodeStrong("twelve-chars")).toBe(true);
    expect(inviteCodeMatches("short-code1", "short-code1")).toBe(false);
  });
});

describe("redeemBodySchema", () => {
  it("accepts a code with an optional nickname", () => {
    expect(redeemBodySchema.parse({ code: " abc ", nickname: " Salem " })).toEqual({ code: "abc", nickname: "Salem" });
    expect(redeemBodySchema.parse({ code: "abc", nickname: "" })).toEqual({ code: "abc" });
  });

  it("rejects empty codes, long nicknames and unknown fields", () => {
    expect(redeemBodySchema.safeParse({ code: "  " }).success).toBe(false);
    expect(redeemBodySchema.safeParse({ code: "a", nickname: "x".repeat(41) }).success).toBe(false);
    expect(redeemBodySchema.safeParse({ code: "a", role: "admin" }).success).toBe(false);
  });
});
