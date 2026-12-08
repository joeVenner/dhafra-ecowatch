import type { Metadata } from "next";
import { SupervisePanel } from "@/components/panels/supervise-panel";

export const metadata: Metadata = { title: "Team · Dhafra EcoWatch" };

export default function Page() {
  return <SupervisePanel />;
}
