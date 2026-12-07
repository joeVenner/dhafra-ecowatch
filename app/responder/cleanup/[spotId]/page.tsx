import type { Metadata } from "next";
import { Suspense } from "react";
import { CleanupScreen } from "@/components/cleanup/cleanup-screen";

export const metadata: Metadata = { title: "After photo · Dhafra EcoWatch" };

// The spot id is request-time data, so the screen renders inside a Suspense boundary.
export default function CleanupPage() {
  return (
    <Suspense fallback={null}>
      <CleanupScreen />
    </Suspense>
  );
}
