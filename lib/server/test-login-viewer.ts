import "server-only";
import { parseDemoLogins } from "@/lib/auth/demo-logins";
import type { Caller } from "@/lib/server/auth";

/** What a caller may see of other people's emails: test logins see only their own and the test logins'. */
export function viewerOf(caller: Caller): { readonly isTestLogin: boolean; readonly visibleEmails: ReadonlySet<string> } {
  const visible = new Set(parseDemoLogins(process.env.DEMO_LOGINS).map((login) => login.email.toLowerCase()));
  if (caller.email) {
    visible.add(caller.email.toLowerCase());
  }
  return { isTestLogin: caller.isTestLogin, visibleEmails: visible };
}
