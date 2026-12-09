import { z } from "zod";

/**
 * Shared test logins shown on the sign-in page so testers can try each staff role. They come
 * from the DEMO_LOGINS environment variable (JSON, written by `npm run demo-logins`), never from
 * the code, so they can be changed or removed with a redeploy. Yassir chose to show them in
 * full on the public page (9 Dec 2026, docs/decisions.md).
 */

export const DEMO_LOGIN_ROLES = ["responder", "supervisor", "admin"] as const;
export type DemoLoginRole = (typeof DEMO_LOGIN_ROLES)[number];

const demoLoginSchema = z.object({
  role: z.enum(DEMO_LOGIN_ROLES),
  email: z.email().max(254),
  password: z.string().min(8).max(128),
});

const demoLoginsSchema = z.array(demoLoginSchema).max(DEMO_LOGIN_ROLES.length);

export type DemoLogin = z.infer<typeof demoLoginSchema>;

/** The test logins in role order (worker first), or none when the variable is unset or invalid. */
export function parseDemoLogins(raw: string | undefined): readonly DemoLogin[] {
  if (!raw || raw.trim() === "") {
    return [];
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    // Never log the value: it holds passwords.
    console.warn("DEMO_LOGINS is not valid JSON; no test logins are shown.");
    return [];
  }
  const parsed = demoLoginsSchema.safeParse(json);
  if (!parsed.success) {
    console.warn("DEMO_LOGINS has the wrong shape; no test logins are shown.");
    return [];
  }
  const seen = new Set<DemoLoginRole>();
  return [...parsed.data]
    .sort((a, b) => DEMO_LOGIN_ROLES.indexOf(a.role) - DEMO_LOGIN_ROLES.indexOf(b.role))
    .filter((login) => (seen.has(login.role) ? false : (seen.add(login.role), true)));
}
