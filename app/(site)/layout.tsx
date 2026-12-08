import { SiteChrome } from "@/components/nav/site-chrome";

/** Public pages share one frame: top bar and, on phones, the bottom tab bar. */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return <SiteChrome>{children}</SiteChrome>;
}
