import { z } from "zod";
import { ROLES, STAFF_ROLES } from "@/lib/auth/roles";

/**
 * Admin account management: request shapes, the password rule and how database
 * results become API answers. Pure and shared by the API routes and the panel.
 */

/** Long enough to resist guessing; bcrypt (used by Supabase Auth) ignores bytes past 72. */
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 72;

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email());

export const createAccountSchema = z
  .object({
    email: emailSchema,
    password: z
      .string()
      .min(MIN_PASSWORD_LENGTH)
      // bcrypt counts bytes, not characters: longer multi-byte passwords would be silently cut.
      .refine((value) => new TextEncoder().encode(value).length <= MAX_PASSWORD_LENGTH),
    role: z.enum(STAFF_ROLES),
    nickname: z.string().trim().min(1).max(40).optional(),
  })
  .strict();
export type CreateAccountInput = z.infer<typeof createAccountSchema>;

export const changeAccountSchema = z
  .object({
    role: z.enum(ROLES).optional(),
    isDisabled: z.boolean().optional(),
  })
  .strict()
  .refine((body) => body.role !== undefined || body.isDisabled !== undefined, { message: "nothing to change" });
export type ChangeAccountInput = z.infer<typeof changeAccountSchema>;

export const accountEntrySchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  role: z.enum(ROLES),
  nickname: z.string().nullable(),
  isDisabled: z.boolean(),
  points: z.number().int(),
  createdAt: z.string(),
  lastSignInAt: z.string().nullable(),
});
export type AccountEntry = z.infer<typeof accountEntrySchema>;

export interface AccountRow {
  readonly id: string;
  readonly email: string | null;
  readonly role: string;
  readonly nickname: string | null;
  readonly is_disabled: boolean;
  readonly points: number;
  readonly created_at: string;
  readonly last_sign_in_at: string | null;
}

/** Database rows to API entries; rows with an unknown role are dropped and logged, never shown half-broken. */
export function toAccountEntries(rows: readonly AccountRow[]): AccountEntry[] {
  const entries: AccountEntry[] = [];
  for (const row of rows) {
    const parsed = accountEntrySchema.safeParse({
      id: row.id,
      email: row.email,
      role: row.role,
      nickname: row.nickname,
      isDisabled: row.is_disabled,
      points: row.points,
      createdAt: row.created_at,
      lastSignInAt: row.last_sign_in_at,
    });
    if (parsed.success) {
      entries.push(parsed.data);
    } else {
      console.warn("Skipping account row with unexpected shape", row.id);
    }
  }
  return entries;
}

export type ChangeOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: "not_found" | "forbidden" | "conflict" | "invalid_request"; readonly detail: string };

/** Maps the result text of `admin_change_account` to an API answer. */
export function changeOutcome(result: unknown): ChangeOutcome {
  switch (result) {
    case "ok":
      return { ok: true };
    case "not_found":
      return { ok: false, code: "not_found", detail: "account_not_found" };
    case "self":
      return { ok: false, code: "forbidden", detail: "cannot_change_self" };
    case "last_admin":
      return { ok: false, code: "conflict", detail: "last_admin" };
    case "invalid_role":
      return { ok: false, code: "invalid_request", detail: "invalid_role" };
    case "forbidden":
      return { ok: false, code: "forbidden", detail: "not_admin" };
    case "anonymous_subject":
      return { ok: false, code: "conflict", detail: "anonymous_subject" };
    case "not_provisioned":
      return { ok: false, code: "conflict", detail: "not_provisioned" };
    default:
      throw new Error(`Unexpected admin_change_account result: ${String(result)}`);
  }
}

/** A strong random temporary password the admin hands over in person (browser or Node crypto). */
export function generateTemporaryPassword(randomValues: (array: Uint8Array) => Uint8Array): string {
  // No look-alike characters (0/O, 1/l/I), so it can be read out loud or copied by hand.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = randomValues(new Uint8Array(16));
  let password = "";
  for (const byte of bytes) {
    // 256 % 57 bias is small and irrelevant for a one-time password that is changed on first use.
    password += alphabet[byte % alphabet.length];
  }
  return password;
}
