import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { AccountProvider } from "@/lib/auth/use-account";
import { I18nProvider } from "@/lib/i18n/i18n-provider";
import "./globals.css";

// One family covering Arabic and Latin, so both UI languages look consistent.
const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-plex-arabic",
  subsets: ["arabic", "latin"],
  weight: ["400", "600", "700"],
});

export const metadata: Metadata = {
  title: "Dhafra EcoWatch",
  description: "Report desert waste in one minute and help protect camels in Al Dhafra.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f1e3",
};

// Runs before first paint so a saved English choice never flashes as right-to-left Arabic.
// Static string with no user input; storage errors fall back to the Arabic default.
const APPLY_SAVED_LANGUAGE = `try{var l=localStorage.getItem("dhafra.language");if(l==="en"){document.documentElement.lang="en";document.documentElement.dir="ltr"}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Arabic is the default; the inline script and the provider may switch lang/dir on the client.
    <html lang="ar" dir="rtl" suppressHydrationWarning className={`${plexArabic.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPLY_SAVED_LANGUAGE }} />
      </head>
      <body className="min-h-full">
        <I18nProvider>
          <AccountProvider>{children}</AccountProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
