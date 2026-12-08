import type { Metadata } from "next";
import { WorkPanel } from "@/components/panels/work-panel";

export const metadata: Metadata = { title: "My work · Dhafra EcoWatch" };

export default function Page() {
  return <WorkPanel />;
}
