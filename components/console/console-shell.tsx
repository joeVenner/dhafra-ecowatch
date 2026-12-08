"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import { RoleGate } from "@/components/auth/role-gate";
import { ROLE_LABEL_KEYS } from "@/components/auth/role-label";
import { BrandMark } from "@/components/brand/brand-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { Icon } from "@/components/nav/icons";
import { isStaffSession, WORKER_ROLES } from "@/lib/auth/roles";
import { useAccount } from "@/lib/auth/use-account";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { consoleSectionsFor, isCurrentPath, rolesForConsolePath } from "@/lib/nav/sections";
import type { Me } from "@/lib/responders/client-api";
import { signOut } from "@/lib/supabase/browser";

interface Staff {
  readonly me: Me;
  readonly token: string;
}

const StaffContext = createContext<Staff | null>(null);

/** The signed-in staff member, for console pages (only rendered inside the console shell). */
export function useStaff(): Staff {
  const staff = useContext(StaffContext);
  if (!staff) {
    throw new Error("useStaff must be used inside the console shell");
  }
  return staff;
}

const pill =
  "inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-ink px-4 text-sm font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";

function ConsoleFrame({ me, children }: { readonly me: Me | null; readonly children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const sections = me ? consoleSectionsFor(me.role) : [];

  const handleSignOut = () => {
    setIsSigningOut(true);
    void signOut().finally(() => {
      setIsSigningOut(false);
      router.push("/");
    });
  };

  const menu = (layout: "rail" | "strip") => (
    <ul className={layout === "rail" ? "flex flex-col gap-1" : "flex gap-1 overflow-x-auto px-4 pb-2"}>
      {sections.map((section) => {
        const isCurrent = isCurrentPath(pathname, section.href);
        return (
          <li key={section.href} className="shrink-0">
            <Link
              href={section.href}
              aria-current={isCurrent ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 font-bold focus-visible:outline-4 focus-visible:outline-focus ${
                isCurrent ? "bg-ink text-sand" : "hover:bg-ink/10"
              } ${layout === "strip" ? "rounded-full border-2 border-ink/20 text-sm" : ""}`}
            >
              <Icon name={section.icon} />
              {t(section.label)}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
      <div className="flex min-h-dvh flex-col md:flex-row">
        <aside className="hidden w-64 shrink-0 flex-col gap-6 border-e-2 border-ink/10 bg-white/60 p-4 md:flex">
          <Link href="/console" className="flex min-h-12 items-center gap-2 text-lg font-bold">
            <BrandMark className="h-8 w-8" />
            {t("navConsole")}
          </Link>
          <nav aria-label={t("consoleMenu")}>{menu("rail")}</nav>
          <Link href="/" className="mt-auto flex min-h-11 items-center gap-2 px-3 font-semibold underline underline-offset-4">
            <Icon name="globe" />
            {t("navPublicSite")}
          </Link>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b-2 border-ink/10 bg-sand/95 backdrop-blur">
            <div className="flex items-center justify-between gap-3 px-4 py-2">
              <Link href="/console" className="flex min-h-12 items-center gap-2 font-bold md:hidden">
                <BrandMark className="h-8 w-8" />
                {t("navConsole")}
              </Link>
              <p className="hidden font-semibold md:block">{me ? t(ROLE_LABEL_KEYS[me.role]) : null}</p>
              <div className="flex items-center gap-2">
                {me && (
                  <button type="button" onClick={handleSignOut} disabled={isSigningOut} className={`${pill} disabled:opacity-40`}>
                    {t("signOut")}
                  </button>
                )}
                <LanguageToggle />
              </div>
            </div>
            <nav aria-label={t("consoleMenu")} className="md:hidden">
              {menu("strip")}
            </nav>
          </header>
          <main className="screen-in mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-8">
            {children}
          </main>
        </div>
      </div>
  );
}

/**
 * Staff console frame: a side menu on wide screens, a scrolling menu strip on phones. The menu
 * only lists what the person's role may open. The frame always renders its page (Next.js checks
 * every segment for instant navigation); each page guards itself with ConsoleGate.
 */
export function ConsoleShell({ children }: { readonly children: ReactNode }) {
  const account = useAccount();
  const me = account.kind === "ready" && isStaffSession(account.me) ? account.me : null;
  return <ConsoleFrame me={me}>{children}</ConsoleFrame>;
}


/**
 * Guards one console page: shows it only to the roles its section allows, and gives it the
 * signed-in staff member. A convenience for people: the API routes behind it check again.
 */
export function ConsoleGate({ children }: { readonly children: ReactNode }) {
  const pathname = usePathname();
  return (
    <RoleGate allowed={rolesForConsolePath(pathname) ?? WORKER_ROLES}>
      {(me, token) => <StaffContext.Provider value={{ me, token }}>{children}</StaffContext.Provider>}
    </RoleGate>
  )
}
