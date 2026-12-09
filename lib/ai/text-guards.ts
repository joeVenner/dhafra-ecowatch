/**
 * AI-written text must not carry links, emails or phone numbers (7 or more digits; counts
 * like "120 spots" are fine): those come only from people
 * (security audits 2026-12-09). Digits are folded to ASCII first, so Arabic-Indic, Persian and
 * full-width numbers are caught too. Spelled-out numbers and "dot com" cannot be caught by a
 * pattern: staff review every draft before use, and the UI says so.
 */
const LINK_OR_PHONE = /https?:|hxxp|www\.|\b[\w-]+\.(?:com|net|org|ae|gov|io|ly|me|co|info|biz)\b|@|(?:\d[\s().-]?){7,}/iu;

function toAsciiDigits(text: string): string {
  // NFKC folds full-width digits; Arabic-Indic (U+0660–0669) and Persian (U+06F0–06F9) need a map.
  return text.normalize("NFKC").replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}

export function hasLinkOrPhone(...texts: readonly string[]): boolean {
  return texts.some((text) => LINK_OR_PHONE.test(toAsciiDigits(text)));
}
