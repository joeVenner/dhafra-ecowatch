/**
 * AI-written text must not carry links or phone numbers: those come only from people
 * (security audit 2026-12-09). Long digit runs catch phone numbers in any format.
 */
const LINK_OR_PHONE = /https?:|www\.|\d{3,}|\d[\d\s-]{6,}\d/i;

export function hasLinkOrPhone(...texts: readonly string[]): boolean {
  return texts.some((text) => LINK_OR_PHONE.test(text));
}
