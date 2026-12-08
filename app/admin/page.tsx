import type { Metadata } from "next";
import { AdminPanel } from "@/components/panels/admin-panel";

export const metadata: Metadata = { title: "Admin · Dhafra EcoWatch" };

export default function Page() {
  return <AdminPanel />;
}
