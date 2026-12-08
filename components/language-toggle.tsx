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
      className="btn btn-secondary btn-sm"
    >
      {t("switchLanguage")}
    </button>
  );
}
