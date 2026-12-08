import type { Role } from "@/lib/auth/roles";
import type { MessageKey } from "@/lib/i18n/messages";

/** The friendly name shown for each database role. */
export const ROLE_LABEL_KEYS: Readonly<Record<Role, MessageKey>> = {
  reporter: "roleReporter",
  responder: "roleResponder",
  supervisor: "roleSupervisor",
  admin: "roleAdmin",
};
