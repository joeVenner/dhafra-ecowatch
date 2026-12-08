import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/lib/i18n/messages";

/**
 * The interface uses the SVG icon set (lib/ui/icon-paths.ts), never emoji or symbol-font glyphs:
 * they render differently on every phone and read as playful. Plain arrows in text are fine.
 */
const FORBIDDEN = /[\u{2039}\u{203A}\u{2139}\u{2300}-\u{23FF}\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{25A0}-\u{25FF}\u{2B00}-\u{2BFF}\u{27F3}\u{FE0F}]/u;

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) {
      return sourceFiles(path);
    }
    return /\.(tsx?|css)$/.test(name) ? [path] : [];
  });
}

describe("no emoji in the interface", () => {
  it("has none in any message, English or Arabic", () => {
    for (const [language, messages] of Object.entries(MESSAGES)) {
      for (const [key, text] of Object.entries(messages)) {
        expect(FORBIDDEN.test(text), `${language}.${key}`).toBe(false);
      }
    }
  });

  it("has none in components, pages or library code", () => {
    const offenders = ["app", "components", "lib"].flatMap(sourceFiles).filter((path) => FORBIDDEN.test(readFileSync(path, "utf8")));
    expect(offenders).toEqual([]);
  });
});
