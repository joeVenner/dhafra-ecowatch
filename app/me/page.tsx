import type { Metadata } from "next";
import { MePanel } from "@/components/panels/me-panel";

export const metadata: Metadata = { title: "My account · Dhafra EcoWatch" };

export default function Page() {
  return <MePanel />;
}
