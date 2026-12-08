"use client";

import type { ReactNode } from "react";
import { AppHeader } from "@/components/auth/app-header";
import { RoleGate } from "@/components/auth/role-gate";
import type { Role } from "@/lib/auth/roles";
import type { Me } from "@/lib/responders/client-api";

/** Page frame shared by every role panel: header, then the panel if the role fits. */
export function PanelShell({
  allowed,
  width = "max-w-3xl",
  children,
}: {
  readonly allowed: readonly Role[];
  readonly width?: string;
  readonly children: (me: Me, token: string) => ReactNode;
}) {
  return (
    <main className={`screen-in mx-auto flex min-h-dvh ${width} flex-col gap-6 p-4`}>
      <AppHeader />
      <RoleGate allowed={allowed}>{children}</RoleGate>
    </main>
  );
}
