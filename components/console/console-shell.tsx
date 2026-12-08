"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, Suspense, useContext, useState, type ReactNode } from "react";
import { RoleGate } from "@/components/auth/role-gate";
import { ROLE_LABEL_KEYS } from "@/components/auth/role-label";
import { BrandMark } from "@/components/brand/brand-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { Icon } from "@/components/nav/icons";
import { isStaffSession, WORKER_ROLES } from "@/lib/auth/roles";
import { useAccount } from "@/lib/auth/use-account";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { consoleSectionsFor, isCurrentPath, rolesForConsolePath, type NavItem } from "@/lib/nav/sections";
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

type MenuLayout = "rail" | "strip";

/**
 * The console menu. The current section comes from the URL, which on pages with an id in the
 * path (a spot's page) is only known at request time; the menu therefore renders inside
 * Suspense, with the same menu minus the "current" mark as its instant fallback.
 */
function MenuList({ sections, layout, pathname }: { readonly sections: readonly NavItem[]; readonly layout: MenuLayout; readonly pathname: string | null }) {
  const { t } = useI18n();
  return (
    <ul className={layout === "rail" ? "flex flex-col gap-0.5" : "flex gap-1 overflow-x-auto px-2"}>
      {sections.map((section) => {
        const isCurrent = pathname !== null && isCurrentPath(pathname, section.href);
        return (
          <li key={section.href} className="shrink-0">
            <Link
              href={section.href}
              aria-current={isCurrent ? "page" : undefined}
              className={
                layout === "rail"
                  ? `relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] transition-colors focus-visible:outline-3 focus-visible:outline-focus ${
                      isCurrent
                        ? "bg-ink/[0.06] font-semibold text-ink before:absolute before:inset-y-2 before:start-0 before:w-0.5 before:rounded-full before:bg-ink"
                        : "font-medium text-muted hover:bg-ink/[0.04] hover:text-ink"
                    }`
                  : `relative flex min-h-11 items-center gap-2 px-3 text-sm after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-focus ${
                      isCurrent ? "font-semibold text-ink after:bg-ink" : "font-medium text-muted"
                    }`
              }
            >
              <Icon name={section.icon} className={`h-[18px] w-[18px] ${isCurrent ? "" : "opacity-80"}`} />
              {t(section.label)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function CurrentMenu({ sections, layout }: { readonly sections: readonly NavItem[]; readonly layout: MenuLayout }) {
  return <MenuList sections={sections} layout={layout} pathname={usePathname()} />;
}

function ConsoleMenu({ sections, layout }: { readonly sections: readonly NavItem[]; readonly layout: MenuLayout }) {
  return (
    <Suspense fallback={<MenuList sections={sections} layout={layout} pathname={null} />}>
      <CurrentMenu sections={sections} layout={layout} />
    </Suspense>
  );
}

function ConsoleFrame({ me, children }: { readonly me: Me | null; readonly children: ReactNode }) {
  const { t } = useI18n();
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

  return (
      <div className="flex min-h-dvh flex-col md:flex-row">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 overflow-y-auto border-e border-line bg-paper/70 px-3 py-4 md:flex">
          <Link href="/console" className="flex min-h-11 items-center gap-2.5 px-2 text-[15px] font-bold">
            <BrandMark className="h-8 w-8" />
            <span className="flex flex-col leading-tight">
              {t("appName")}
              <span className="text-xs font-medium text-muted">{t("navConsole")}</span>
            </span>
          </Link>
          <nav aria-label={t("consoleMenu")}>
            <ConsoleMenu sections={sections} layout="rail" />
          </nav>
          <Link href="/" className="btn btn-quiet btn-sm mt-auto justify-start text-muted">
            <Icon name="back" className="h-4 w-4" />
            {t("navPublicSite")}
          </Link>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-line bg-sand/85 backdrop-blur-md">
            <div className="flex h-14 items-center justify-between gap-2 px-4 md:h-16 md:px-8">
              <Link href="/" className="flex min-h-11 items-center gap-2 font-bold md:hidden" aria-label={t("navPublicSite")}>
                <Icon name="back" className="h-4 w-4 text-muted" />
                <BrandMark className="h-7 w-7" />
              </Link>
              <p className="hidden items-center gap-2 text-sm font-medium text-muted md:flex">
                {me ? (
                  <>
                    <span className="chip bg-ink/[0.06] text-ink">{t(ROLE_LABEL_KEYS[me.role])}</span>
                    {me.nickname}
                  </>
                ) : null}
              </p>
              <div className="flex items-center gap-1.5">
                                {me && (
                  <button type="button" onClick={handleSignOut} disabled={isSigningOut} className="btn btn-quiet btn-sm">
                    {t("signOut")}
                  </button>
                )}
                <LanguageToggle />
              </div>
            </div>
            <nav aria-label={t("consoleMenu")} className="border-t border-line/70 md:hidden">
              <ConsoleMenu sections={sections} layout="strip" />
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
