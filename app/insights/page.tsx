import type { Metadata } from "next";
import { InsightsScreen } from "@/components/insights/insights-screen";

export const metadata: Metadata = { title: "Insights · Dhafra EcoWatch" };

export default function InsightsPage() {
  return <InsightsScreen />;
}
