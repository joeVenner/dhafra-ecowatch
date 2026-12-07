import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** Invite attempts allowed per user per hour; the code is short, so guessing must be slow. */
export const INVITE_ATTEMPTS_PER_HOUR = 5;
/** Ceiling across all users, because anonymous identities are cheap to create. */
export const INVITE_ATTEMPTS_GLOBAL_PER_HOUR = 30;
/** A configured code shorter than this is treated as unset: short codes can be guessed. */
export const MIN_INVITE_CODE_LENGTH = 12;

export const redeemBodySchema = z
  .object({
    code: z.string().trim().min(1).max(100),
    nickname: z
      .string()
      .trim()
      .max(40)
      .optional()
      .transform((value) => (value === "" ? undefined : value)),
  })
  .strict();

export type RedeemBody = z.infer<typeof redeemBodySchema>;

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Constant-time comparison of the submitted code with the configured one.
 * Hashing first gives equal-length buffers, so length differences leak nothing.
 * A missing or short configured code never matches: responder sign-in is then disabled.
 */
export function inviteCodeMatches(submitted: string, configured: string): boolean {
  if (!isInviteCodeStrong(configured)) {
    return false;
  }
  return timingSafeEqual(digest(submitted.trim()), digest(configured.trim()));
}

/** True when the configured code is long enough to resist guessing. */
export function isInviteCodeStrong(configured: string): boolean {
  return configured.trim().length >= MIN_INVITE_CODE_LENGTH;
}
