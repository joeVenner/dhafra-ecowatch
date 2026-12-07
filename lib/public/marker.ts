import type { PriorityLevel, SpotStatus } from "@/lib/rules/types";

/**
 * Map marker appearance. Every marker carries a symbol as well as a colour, so status
 * and priority never depend on colour alone (spec 13). Pure, for tests and the legend.
 */

export type MarkerKind = "cleaned" | "in_progress" | PriorityLevel;

export interface MarkerStyle {
  readonly symbol: string;
  readonly background: string;
  readonly foreground: string;
}

export const MARKER_STYLES: Readonly<Record<MarkerKind, MarkerStyle>> = {
  critical: { symbol: "!!", background: "#b42318", foreground: "#ffffff" },
  high: { symbol: "!", background: "#f5b301", foreground: "#1c1917" },
  medium: { symbol: "•", background: "#1c1917", foreground: "#f7f1e3" },
  low: { symbol: "·", background: "#ffffff", foreground: "#1c1917" },
  in_progress: { symbol: "⟳", background: "#1d4ed8", foreground: "#ffffff" },
  cleaned: { symbol: "✓", background: "#166534", foreground: "#ffffff" },
};

export function markerKind(status: SpotStatus, priority: PriorityLevel): MarkerKind {
  if (status === "cleaned") {
    return "cleaned";
  }
  if (status === "claimed" || status === "pending_review") {
    return "in_progress";
  }
  return priority;
}
