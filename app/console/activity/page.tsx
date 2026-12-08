import { ConsoleGate } from "@/components/console/console-shell";
import type { Metadata } from "next";
import { ActivitySection } from "@/components/console/sections/activity-section";

export const metadata: Metadata = { title: "Activity · Dhafra EcoWatch" };

export default function Page() {
  return (
    <ConsoleGate>
      <ActivitySection />
    </ConsoleGate>
  );
}
