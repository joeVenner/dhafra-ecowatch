import { describe, expect, it } from "vitest";
import { AMOUNT_LABELS, format, MESSAGES, WASTE_TYPE_LABELS, directionOf } from "@/lib/i18n/messages";

describe("messages", () => {
  it("has the same keys in Arabic and English", () => {
    expect(Object.keys(MESSAGES.ar).sort()).toEqual(Object.keys(MESSAGES.en).sort());
  });

  it("uses the same placeholders in both languages", () => {
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(MESSAGES.en) as (keyof typeof MESSAGES.en)[]) {
      expect(placeholders(MESSAGES.ar[key]), key).toEqual(placeholders(MESSAGES.en[key]));
    }
  });

  it("writes Arabic text in Arabic script", () => {
    expect(MESSAGES.ar.reportWaste).toMatch(/[؀-ۿ]/);
    for (const label of [...Object.values(WASTE_TYPE_LABELS), ...Object.values(AMOUNT_LABELS)]) {
      expect(label.ar).toMatch(/[؀-ۿ]/);
    }
  });

  it("formats placeholders and leaves unknown ones visible", () => {
    expect(format("±{accuracy} m", { accuracy: 8 })).toBe("±8 m");
    expect(format("{missing} x")).toBe("{missing} x");
  });

  it("maps Arabic to right to left", () => {
    expect(directionOf("ar")).toBe("rtl");
    expect(directionOf("en")).toBe("ltr");
  });
});
