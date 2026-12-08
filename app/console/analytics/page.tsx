import { ConsoleGate } from "@/components/console/console-shell";
import type { Metadata } from "next";
import { AnalyticsSection } from "@/components/console/sections/analytics-section";

export const metadata: Metadata = { title: "Analytics · Dhafra EcoWatch" };

export default function Page() {
  return (
    <ConsoleGate>
      <AnalyticsSection />
    </ConsoleGate>
  );
}
