/**
 * Small stroke icons for navigation. Decorative only: every icon sits next to a text label,
 * so they are hidden from screen readers.
 */

export type IconName =
  | "home"
  | "camera"
  | "map"
  | "chart"
  | "user"
  | "grid"
  | "broom"
  | "inbox"
  | "pin"
  | "users"
  | "key"
  | "clock"
  | "globe";

const PATHS: Readonly<Record<IconName, string>> = {
  home: "M3 11 12 4l9 7M5 10v10h5v-6h4v6h5V10",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14",
  chart: "M4 20h16M7 16v-5M12 16V7M17 16v-8",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c1-4 4-6 8-6s7 2 8 6",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  broom: "M14 3 9 12M6 12h8l2 9H4zM8 16v5M12 16v5",
  inbox: "M3 13h5l1 3h6l1-3h5M5 5h14l2 8v6H3v-6z",
  pin: "M12 21s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12M12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4",
  users: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 20c.7-3.3 3-5 6-5s5.3 1.7 6 5M16 5a3 3 0 0 1 0 6M18 15c1.8.6 3 2.3 3.4 5",
  key: "M15 9a4 4 0 1 0-3.5 4L4 20.5V22h3l1-1v-2h2v-2h2l1.5-1.5",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3c2.5 2.7 3.5 5.7 3.5 9s-1 6.3-3.5 9c-2.5-2.7-3.5-5.7-3.5-9s1-6.3 3.5-9",
};

export function Icon({ name, className = "h-5 w-5" }: { readonly name: IconName; readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={PATHS[name]} />
    </svg>
  );
}
