/**
 * Wraps a left-to-right value (an email, a code) in Unicode isolate marks so it cannot
 * reorder the surrounding Arabic sentence when interpolated into a translated string.
 */
export function isolateLtr(value: string): string {
  return `⁦${value}⁩`;
}
