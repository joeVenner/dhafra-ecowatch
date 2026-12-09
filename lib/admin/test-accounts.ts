/**
 * Limits for the shared test logins shown on the public sign-in page (security audit, 9 Dec
 * 2026). A test admin can use every screen and change the other test accounts, but cannot create
 * accounts, cannot change a real account, and sees other people's emails masked. This keeps
 * the owner from being locked out and stops backdoor admins that would outlive a password change.
 */

/** Test logins carry this server-only marker in their auth app_metadata (set by scripts/demo-logins.mjs). */
export const TEST_LOGIN_MARKER = "test_login";

export function isTestLogin(appMetadata: Readonly<Record<string, unknown>> | null | undefined): boolean {
  return appMetadata?.[TEST_LOGIN_MARKER] === true;
}

/** "yassir@example.org" becomes "y***@example.org"; anything without an "@" becomes "***". */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0) {
    return "***";
  }
  return `${email.charAt(0)}***${email.slice(at)}`;
}

/**
 * The email a caller may see: in full for real admins, and for test admins only their own and
 * the other test logins' emails; everyone else is masked.
 */
export function emailForViewer(email: string | null, viewer: { readonly isTestLogin: boolean; readonly visibleEmails: ReadonlySet<string> }): string | null {
  if (email === null || !viewer.isTestLogin || viewer.visibleEmails.has(email.toLowerCase())) {
    return email;
  }
  return maskEmail(email);
}
