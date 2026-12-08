import { describe, expect, it } from "vitest";
import { CAMEL_FACTS, HEADLINE_FACT } from "@/lib/content/camel-facts";

const ALL_FACTS = [HEADLINE_FACT, ...CAMEL_FACTS];

describe("camel facts on the landing page", () => {
  it("gives every fact a value, a label and a named source in both languages", () => {
    for (const fact of ALL_FACTS) {
      for (const language of ["en", "ar"] as const) {
        expect(fact.value[language].trim(), fact.id).not.toBe("");
        expect(fact.label[language].trim(), fact.id).not.toBe("");
        expect(fact.source.name[language].trim(), fact.id).not.toBe("");
      }
    }
  });

  it("links every source over HTTPS", () => {
    for (const fact of ALL_FACTS) {
      expect(new URL(fact.source.url).protocol, fact.id).toBe("https:");
    }
  });

  it("keeps the same digits in both languages, so the numbers cannot drift apart", () => {
    const digits = (text: string): string => text.replace(/[^0-9]/g, "");
    for (const fact of ALL_FACTS) {
      expect(digits(fact.value.ar), fact.id).toBe(digits(fact.value.en));
      expect(digits(fact.label.ar), fact.id).toBe(digits(fact.label.en));
    }
  });

  it("uses unique ids", () => {
    expect(new Set(ALL_FACTS.map((fact) => fact.id)).size).toBe(ALL_FACTS.length);
  });
});
