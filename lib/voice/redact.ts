/**
 * Removes phone numbers and email addresses from voice transcripts before they are
 * stored or shown to responders. Reporters are asked not to say names; contact
 * details are the identifiers we can reliably catch.
 */

export const REDACTED = "[…]";

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu;
// Seven or more digits (Western, Arabic-Indic or Persian), allowing spaces, dots, dashes,
// brackets and a leading + between them: phone numbers, not years or amounts.
const PHONE = /\+?[\d٠-٩۰-۹](?:[\s.\-()]*[\d٠-٩۰-۹]){6,}/gu;

export function redactContactDetails(text: string): string {
  return text.replace(EMAIL, REDACTED).replace(PHONE, REDACTED);
}
