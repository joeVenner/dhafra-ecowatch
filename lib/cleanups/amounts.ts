/** Bounds shared by the clean-up form (browser) and its server-side parser. */
export const MAX_KG_REMOVED = 10_000;
export const MAX_BAGS_FILLED = 1_000;

export type AmountParse = { readonly ok: true; readonly value: number | null } | { readonly ok: false };

/**
 * Reads an optional amount typed by a responder. Empty means "not given"; anything
 * else must be a number in range (and whole, for bags). Accepts a comma decimal
 * separator and Arabic-Indic digits, as typed on Arabic keyboards.
 */
export function parseOptionalAmount(text: string, max: number, isInteger: boolean): AmountParse {
  const normalised = text
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[,٫]/, ".");
  if (normalised === "") {
    return { ok: true, value: null };
  }
  if (!/^\d+(\.\d+)?$/.test(normalised)) {
    return { ok: false };
  }
  const value = Number(normalised);
  if (!Number.isFinite(value) || value < 0 || value > max || (isInteger && !Number.isInteger(value))) {
    return { ok: false };
  }
  return { ok: true, value };
}
