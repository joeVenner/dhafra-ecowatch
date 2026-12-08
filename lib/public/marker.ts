import type { PriorityLevel, SpotStatus } from "@/lib/rules/types";
import type { IconName } from "@/lib/ui/icon-paths";

/**
 * Map marker appearance. Every marker carries a symbol as well as a colour, so status
 * and priority never depend on colour alone (spec 13). Pure, for tests and the legend.
 */

export type MarkerKind = "cleaned" | "in_progress" | PriorityLevel;

/** Short text for priority levels, a stroke icon for progress states. Never an emoji. */
export type MarkerMark = { readonly text: string } | { readonly icon: IconName };

export interface MarkerStyle {
  readonly mark: MarkerMark;
  readonly background: string;
  readonly foreground: string;
}

export const MARKER_STYLES: Readonly<Record<MarkerKind, MarkerStyle>> = {
  critical: { mark: { icon: "alert" }, background: "#b42318", foreground: "#ffffff" },
  high: { mark: { icon: "up" }, background: "#f5b301", foreground: "#1c1917" },
  medium: { mark: { icon: "minus" }, background: "#1c1917", foreground: "#f7f1e3" },
  low: { mark: { icon: "down" }, background: "#ffffff", foreground: "#1c1917" },
  in_progress: { mark: { icon: "refresh" }, background: "#1d4ed8", foreground: "#ffffff" },
  cleaned: { mark: { icon: "check" }, background: "#166534", foreground: "#ffffff" },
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
