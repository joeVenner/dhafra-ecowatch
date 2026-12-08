"use client";

import { Icon, type IconName } from "@/components/nav/icons";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { LEVEL_LABELS } from "@/lib/i18n/messages";
import type { PriorityLevel } from "@/lib/rules/types";

/** Priority shows a word and a shape as well as a colour, never colour alone (spec 13). */
export const LEVEL_STYLE: Readonly<Record<PriorityLevel, { readonly icon: IconName; readonly className: string }>> = {
  critical: { icon: "alert", className: "bg-danger text-white" },
  high: { icon: "up", className: "bg-warn text-ink" },
  medium: { icon: "minus", className: "bg-ink/[0.08] text-ink" },
  low: { icon: "down", className: "bg-paper text-ink ring-1 ring-inset ring-line-strong" },
};

export function PriorityBadge({ level }: { readonly level: PriorityLevel }) {
  const { language } = useI18n();
  const style = LEVEL_STYLE[level];
  return (
    <span className={`chip ${style.className}`}>
      <Icon name={style.icon} className="h-3.5 w-3.5" />
      {LEVEL_LABELS[level][language]}
    </span>
  );
}
