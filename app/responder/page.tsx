import type { Metadata } from "next";
import { ResponderScreen } from "@/components/responder/responder-screen";

export const metadata: Metadata = { title: "Responders · Dhafra EcoWatch" };

export default function ResponderPage() {
  return <ResponderScreen />;
}
