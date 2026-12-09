import type { Metadata } from "next";
import { LoginScreen } from "@/components/auth/login-screen";
import { parseDemoLogins } from "@/lib/auth/demo-logins";

// Kept out of search engines and archives: the page shows shared test logins.
export const metadata: Metadata = { title: "Sign in · Dhafra EcoWatch", robots: { index: false, follow: false } };

export default function Page() {
  return <LoginScreen demoLogins={parseDemoLogins(process.env.DEMO_LOGINS)} />;
}
