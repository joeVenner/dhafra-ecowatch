import { describe, expect, it } from "vitest";
import { createThrottle } from "@/lib/server/throttle";
import { hasLinkOrPhone } from "@/lib/ai/text-guards";

describe("createThrottle", () => {
  it("allows one call per person per window", () => {
    const throttle = createThrottle(5000);
    expect(throttle.isTooSoon("a", 0)).toBe(false);
    expect(throttle.isTooSoon("a", 4999)).toBe(true);
    expect(throttle.isTooSoon("b", 4999)).toBe(false);
    expect(throttle.isTooSoon("a", 5000)).toBe(false);
  });
});

describe("hasLinkOrPhone", () => {
  it("flags links and phone numbers but not short counts", () => {
    expect(hasLinkOrPhone("see www.example.com")).toBe(true);
    expect(hasLinkOrPhone("call 050 123 4567")).toBe(true);
    expect(hasLinkOrPhone("ok", "https://x")).toBe(true);
    expect(hasLinkOrPhone("5 spots, 40% at weekends")).toBe(false);
  });
});
