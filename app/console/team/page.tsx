import { ConsoleGate } from "@/components/console/console-shell";
import type { Metadata } from "next";
import { TeamSection } from "@/components/console/sections/team-section";

export const metadata: Metadata = { title: "Team · Dhafra EcoWatch" };

export default function Page() {
  return (
    <ConsoleGate>
      <TeamSection />
    </ConsoleGate>
  );
}
