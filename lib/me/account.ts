import { z } from "zod";

/** Optional reporter account: email + password, no email confirmation (decided 8 Dec). */

export const MIN_REPORTER_PASSWORD_LENGTH = 10;
/** bcrypt reads at most 72 bytes; longer multi-byte passwords would be silently cut. */
export const MAX_PASSWORD_BYTES = 72;

export const saveAccountSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    password: z
      .string()
      .min(MIN_REPORTER_PASSWORD_LENGTH)
      .refine((value) => new TextEncoder().encode(value).length <= MAX_PASSWORD_BYTES),
  })
  .strict();
export type SaveAccountInput = z.infer<typeof saveAccountSchema>;

export type SaveAccountFailure = "email_taken" | "weak_password" | "rate_limited" | "already_named" | "network" | "failed";

/** Maps a Supabase auth error to what the person is told. */
export function saveAccountFailure(error: { readonly code?: string; readonly status?: number }): SaveAccountFailure {
  if (error.code === "email_exists" || error.code === "user_already_exists") {
    return "email_taken";
  }
  if (error.code === "weak_password") {
    return "weak_password";
  }
  if (error.status === 429 || error.code === "over_request_rate_limit" || error.code === "over_email_send_rate_limit") {
    return "rate_limited";
  }
  return "failed";
}
