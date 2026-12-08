import { ConsoleGate } from "@/components/console/console-shell";
import { OverviewSection } from "@/components/console/sections/overview-section";

export default function Page() {
  return (
    <ConsoleGate>
      <OverviewSection />
    </ConsoleGate>
  );
}
