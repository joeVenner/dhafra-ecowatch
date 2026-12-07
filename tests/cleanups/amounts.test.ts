import { describe, expect, it } from "vitest";
import { MAX_BAGS_FILLED, MAX_KG_REMOVED, parseOptionalAmount } from "@/lib/cleanups/amounts";

describe("parseOptionalAmount", () => {
  it("treats empty as not given", () => {
    expect(parseOptionalAmount("  ", MAX_KG_REMOVED, false)).toEqual({ ok: true, value: null });
  });

  it("accepts decimals with a dot, comma or Arabic separator, and Arabic digits", () => {
    expect(parseOptionalAmount("2.5", MAX_KG_REMOVED, false)).toEqual({ ok: true, value: 2.5 });
    expect(parseOptionalAmount("2,5", MAX_KG_REMOVED, false)).toEqual({ ok: true, value: 2.5 });
    expect(parseOptionalAmount("٣٫٥", MAX_KG_REMOVED, false)).toEqual({ ok: true, value: 3.5 });
  });

  it("rejects text, negatives, values over the cap and fractional bags", () => {
    expect(parseOptionalAmount("abc", MAX_KG_REMOVED, false).ok).toBe(false);
    expect(parseOptionalAmount("-3", MAX_KG_REMOVED, false).ok).toBe(false);
    expect(parseOptionalAmount("10001", MAX_KG_REMOVED, false).ok).toBe(false);
    expect(parseOptionalAmount("2.5", MAX_BAGS_FILLED, true).ok).toBe(false);
    expect(parseOptionalAmount("1000", MAX_BAGS_FILLED, true)).toEqual({ ok: true, value: 1000 });
  });
});
