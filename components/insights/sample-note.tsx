"use client";

import { InfoTip } from "@/components/ui/info-tip";
import { isolateLtr } from "@/lib/i18n/bidi";
import { useI18n } from "@/lib/i18n/i18n-provider";

/**
 * An (i) beside totals that include generated sample history: the note opens on hover, focus or
 * tap and is read by screen readers. Nothing when there are no samples.
 */
export function SampleNote({ count }: { readonly count: number }) {
  const { t, language } = useI18n();
  if (count === 0) {
    return null;
  }
  return (
    <InfoTip
      label={t("sampleDataLabel")}
      text={t("sampleDataNote", { count: count.toLocaleString(language === "ar" ? "ar-AE" : "en-AE"), flag: isolateLtr("is_sample = yes") })}
    />
  );
}
