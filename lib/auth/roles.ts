/**
 * Roles and what each may do. Database names stay as they were when the app launched;
 * the UI shows friendlier names (see ROLE_LABEL_KEYS).
 *
 * reporter   -> "User": reports waste (anonymous or with an optional account)
 * responder  -> "Worker": claims and cleans spots
 * supervisor -> "Worker admin": assigns and spreads the work, reviews clean-ups (does not clean)
 * admin      -> "Admin": monitors everything and manages staff accounts (does not clean)
 */

export const ROLES = ["reporter", "responder", "supervisor", "admin"] as const;
export type Role = (typeof ROLES)[number];

/** May work the clean-up list: claim, clean, take after photos. */
export const WORKER_ROLES: readonly Role[] = ["responder", "supervisor", "admin"];
/**
 * Have a "My work" clean-up list in the console. Only workers clean (Yassir, 9 Dec 2026); the API
 * still lets the other staff roles finish a clean-up, so nothing in flight breaks.
 */
export const CLEANER_ROLES: readonly Role[] = ["responder"];
/** May assign spots and review doubtful spots and clean-ups. */
export const REVIEW_ROLES: readonly Role[] = ["supervisor", "admin"];
/** May create staff accounts, change roles and disable accounts. */
export const ADMIN_ROLES: readonly Role[] = ["admin"];
/** Roles an admin can give to a staff account. Reporters sign up themselves; nobody is made a reporter by hand. */
export const STAFF_ROLES = ["responder", "supervisor", "admin"] as const satisfies readonly Role[];
export type StaffRole = (typeof STAFF_ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Where a signed-in person lands: their own panel. */
export function homePathFor(role: Role): string {
  switch (role) {
    case "admin":
    case "supervisor":
      return "/console";
    case "responder":
      return "/console/work";
    case "reporter":
      return "/me";
  }
}

/** Named staff, or a worker who joined with the invite code (anonymous by design). */
export function isStaffSession(me: { readonly role: Role; readonly isAnonymous: boolean }): boolean {
  return WORKER_ROLES.includes(me.role) && (!me.isAnonymous || me.role === "responder");
}
