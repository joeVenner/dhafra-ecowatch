/**
 * Stroke icon paths (24 x 24, round caps). Shared by the React Icon component and by map
 * markers, which are built outside React. No emoji or font glyphs anywhere in the UI.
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
  | "globe"
  | "back"
  | "chevron"
  | "external"
  | "navigate"
  | "refresh"
  | "check"
  | "alert"
  | "hazard"
  | "half"
  | "sparkle"
  | "list"
  | "close"
  | "image"
  | "copy"
  | "release"
  | "info"
  | "mic"
  | "stop"
  | "eyeoff"
  | "pause"
  | "play"
  | "search"
  | "up"
  | "down"
  | "minus"
  | "star";

export const ICON_PATHS: Readonly<Record<IconName, string>> = {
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
  back: "M19 12H5M11 6l-6 6 6 6",
  chevron: "M9 6l6 6-6 6",
  external: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  navigate: "M12 2 4.5 20.3l.7.7L12 18l6.8 3 .7-.7z",
  refresh: "M20 11a8 8 0 0 0-14.9-3.5M4 4v4h4M4 13a8 8 0 0 0 14.9 3.5M20 20v-4h-4",
  check: "M5 12.5l4.5 4.5L19 7",
  alert: "M12 3 2 20h20zM12 10v4M12 17.2v.1",
  hazard: "M8.3 2.75h7.4l5.55 5.55v7.4l-5.55 5.55H8.3L2.75 15.7V8.3zM12 7.75v5M12 16.25h.01",
  half: "M12 3.5v17M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  close: "M6 6l12 12M18 6 6 18",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5v.01",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  release: "M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 8v.01",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5 11a7 7 0 0 0 14 0M12 18v3",
  stop: "M7 7h10v10H7z",
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  minus: "M6 12h12",
  star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
  eyeoff: "M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 8.5 4 9.5 6-.4.9-1.3 2.2-2.6 3.4M6.3 7.6C4.6 8.8 3.3 10.5 2.5 12c1 2 4.5 6 9.5 6 1.5 0 2.9-.4 4.1-.9M9.9 10a3 3 0 0 0 4.1 4.1",
  pause: "M9 6v12M15 6v12",
  play: "M8 5.5v13l10.5-6.5z",
};
