"use client";

import { useI18n } from "@/lib/i18n/i18n-provider";

export function LanguageToggle() {
  const { language, setLanguage, t } = useI18n();
  const next = language === "ar" ? "en" : "ar";
  return (
    <button
      type="button"
      onClick={() => setLanguage(next)}
      lang={next}
      className="min-h-12 rounded-full border-2 border-ink px-5 text-base font-semibold text-ink focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {t("switchLanguage")}
    </button>
  );
}
