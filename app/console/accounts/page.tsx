import { ConsoleGate } from "@/components/console/console-shell";
import type { Metadata } from "next";
import { AccountsSection } from "@/components/console/sections/accounts-section";

export const metadata: Metadata = { title: "Accounts · Dhafra EcoWatch" };

export default function Page() {
  return (
    <ConsoleGate>
      <AccountsSection />
    </ConsoleGate>
  );
}
