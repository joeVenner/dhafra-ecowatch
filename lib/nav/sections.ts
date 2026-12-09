import { ADMIN_ROLES, CLEANER_ROLES, REVIEW_ROLES, WORKER_ROLES, type Role } from "@/lib/auth/roles";
import type { MessageKey } from "@/lib/i18n/messages";
import type { IconName } from "@/components/nav/icons";

/** One navigation entry: where it goes, its label and icon. */
export interface NavItem {
  readonly href: string;
  readonly label: MessageKey;
  readonly icon: IconName;
}

/** The public site's main navigation, in order. "Report" sits in the middle of the phone tab bar. */
export const SITE_NAV: readonly NavItem[] = [
  { href: "/", label: "navHome", icon: "home" },
  { href: "/map", label: "navMap", icon: "map" },
  { href: "/report", label: "navReport", icon: "camera" },
  { href: "/insights", label: "navInsights", icon: "chart" },
  { href: "/me", label: "navMe", icon: "user" },
];

interface ConsoleSection extends NavItem {
  readonly roles: readonly Role[];
}

/** Every staff console section and who may open it. The API routes behind each one check again. */
const CONSOLE_SECTIONS: readonly ConsoleSection[] = [
  { href: "/console", label: "consoleOverview", icon: "grid", roles: WORKER_ROLES },
  { href: "/console/work", label: "consoleWork", icon: "broom", roles: CLEANER_ROLES },
  { href: "/console/review", label: "consoleReview", icon: "inbox", roles: REVIEW_ROLES },
  { href: "/console/assign", label: "consoleAssign", icon: "pin", roles: REVIEW_ROLES },
  { href: "/console/team", label: "consoleTeam", icon: "users", roles: REVIEW_ROLES },
  { href: "/console/accounts", label: "consoleAccounts", icon: "key", roles: ADMIN_ROLES },
  { href: "/console/activity", label: "consoleActivity", icon: "clock", roles: ADMIN_ROLES },
  { href: "/console/hotspots", label: "consoleHotspots", icon: "map", roles: REVIEW_ROLES },
  { href: "/console/analytics", label: "consoleAnalytics", icon: "chart", roles: WORKER_ROLES },
];

/** The console menu for one role, in menu order. Reporters get none. */
export function consoleSectionsFor(role: Role): readonly NavItem[] {
  return CONSOLE_SECTIONS.filter((section) => section.roles.includes(role)).map(({ href, label, icon }) => ({ href, label, icon }));
}

/** The roles allowed on one console path (exact section match), or null for an unknown path. */
export function rolesForConsolePath(pathname: string): readonly Role[] | null {
  return CONSOLE_SECTIONS.find((section) => section.href === pathname)?.roles ?? null;
}

/**
 * Whether a nav item is the current page. "/" and "/console" match only themselves;
 * other items also match their sub-pages.
 */
export function isCurrentPath(pathname: string, href: string): boolean {
  if (href === "/" || href === "/console") {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
