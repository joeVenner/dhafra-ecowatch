"use client";

import { Icon } from "@/components/nav/icons";
import { useI18n } from "@/lib/i18n/i18n-provider";

/** Says plainly that totals include generated sample history. Nothing when there is none. */
export function SampleNote({ count }: { readonly count: number }) {
  const { t, language } = useI18n();
  if (count === 0) {
    return null;
  }
  return (
    <p className="flex items-start gap-2 rounded-xl border border-warn/50 bg-warn/10 px-3 py-2 text-sm font-medium">
      <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
      {t("sampleDataNote", { count: count.toLocaleString(language === "ar" ? "ar-AE" : "en-AE") })}
    </p>
  );
}
