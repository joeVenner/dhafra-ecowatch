import { ConsoleGate } from "@/components/console/console-shell";
import type { Metadata } from "next";
import { ReviewSection } from "@/components/console/sections/review-section";

export const metadata: Metadata = { title: "Review · Dhafra EcoWatch" };

export default function Page() {
  return (
    <ConsoleGate>
      <ReviewSection />
    </ConsoleGate>
  );
}
