import { ConsoleGate } from "@/components/console/console-shell";
import type { Metadata } from "next";
import { AssignSection } from "@/components/console/sections/assign-section";

export const metadata: Metadata = { title: "Assign · Dhafra EcoWatch" };

export default function Page() {
  return (
    <ConsoleGate>
      <AssignSection />
    </ConsoleGate>
  );
}
