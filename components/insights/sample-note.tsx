"use client";

import { useI18n } from "@/lib/i18n/i18n-provider";

/** Says plainly that totals include generated sample history. Nothing when there is none. */
export function SampleNote({ count }: { readonly count: number }) {
  const { t, language } = useI18n();
  if (count === 0) {
    return null;
  }
  return (
    <p className="rounded-xl border-2 border-dashed border-ink/40 bg-warn/15 px-3 py-2 text-sm font-semibold">
      {t("sampleDataNote", { count: count.toLocaleString(language === "ar" ? "ar-AE" : "en-AE") })}
    </p>
  );
}
