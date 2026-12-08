import type { Metadata } from "next";
import { Suspense } from "react";
import { ConsoleGate } from "@/components/console/console-shell";
import { SpotDetailScreen } from "@/components/work/spot-detail-screen";

export const metadata: Metadata = { title: "Spot · Dhafra EcoWatch" };

// The spot id (and with it the path the gate reads) is request-time data, so the gated
// screen renders inside a Suspense boundary; the console frame around it stays instant.
export default function Page() {
  return (
    <Suspense fallback={null}>
      <ConsoleGate>
        <SpotDetailScreen />
      </ConsoleGate>
    </Suspense>
  );
}
