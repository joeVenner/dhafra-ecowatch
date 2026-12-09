import type { Metadata } from "next";
import { LoginScreen } from "@/components/auth/login-screen";
import { parseDemoLogins } from "@/lib/auth/demo-logins";

export const metadata: Metadata = { title: "Sign in · Dhafra EcoWatch" };

export default function Page() {
  return <LoginScreen demoLogins={parseDemoLogins(process.env.DEMO_LOGINS)} />;
}
