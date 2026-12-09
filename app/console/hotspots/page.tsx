import { ConsoleGate } from "@/components/console/console-shell";
import type { Metadata } from "next";
import { HotspotsSection } from "@/components/console/sections/hotspots-section";

export const metadata: Metadata = { title: "Hotspots · Dhafra EcoWatch" };

export default function Page() {
  return (
    <ConsoleGate>
      <HotspotsSection />
    </ConsoleGate>
  );
}
