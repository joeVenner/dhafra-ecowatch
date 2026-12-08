import { ICON_PATHS, type IconName } from "@/lib/ui/icon-paths";

/**
 * Small stroke icons used across the app. Decorative only: every icon sits next to a text label,
 * so they are hidden from screen readers.
 */

export type { IconName } from "@/lib/ui/icon-paths";

/** Icons that point along the reading direction; they flip in Arabic. */
const DIRECTIONAL: ReadonlySet<IconName> = new Set(["back", "chevron", "release"]);

export function Icon({ name, className = "h-5 w-5" }: { readonly name: IconName; readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={DIRECTIONAL.has(name) ? `${className} rtl:-scale-x-100` : className}>
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
