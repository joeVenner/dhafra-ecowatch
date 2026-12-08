import { ConsoleGate } from "@/components/console/console-shell";
import type { Metadata } from "next";
import { WorkSection } from "@/components/console/sections/work-section";

export const metadata: Metadata = { title: "My work · Dhafra EcoWatch" };

export default function Page() {
  return (
    <ConsoleGate>
      <WorkSection />
    </ConsoleGate>
  );
}
