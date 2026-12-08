import type { Metadata } from "next";
import { ConsoleShell } from "@/components/console/console-shell";

export const metadata: Metadata = { title: "Console · Dhafra EcoWatch" };

/** Staff console: one frame and a role-filtered menu around every section. */
export default function ConsoleLayout({ children }: LayoutProps<"/console">) {
  return <ConsoleShell>{children}</ConsoleShell>;
}
