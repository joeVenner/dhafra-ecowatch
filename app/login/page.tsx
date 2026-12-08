import type { Metadata } from "next";
import { LoginScreen } from "@/components/auth/login-screen";

export const metadata: Metadata = { title: "Sign in · Dhafra EcoWatch" };

export default function Page() {
  return <LoginScreen />;
}
