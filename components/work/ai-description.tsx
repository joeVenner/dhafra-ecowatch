"use client";

import { Icon } from "@/components/nav/icons";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { AMOUNT_LABELS, HAZARD_DETAIL_LABELS, LOW_MEDIUM_HIGH_LABELS, WASTE_TYPE_LABELS } from "@/lib/i18n/messages";
import type { SpotReport } from "@/lib/work/spot-detail";

function TypeChips({ types }: { readonly types: readonly (keyof typeof WASTE_TYPE_LABELS)[] }) {
  const { language } = useI18n();
  return (
    <ul className="flex flex-wrap gap-1.5">
      {types.map((type) => (
        <li key={type} className="chip bg-ink/[0.06] font-medium">
          {WASTE_TYPE_LABELS[type][language]}
        </li>
      ))}
    </ul>
  );
}

/**
 * What the AI said about one report's photo (stored when it was sent; nothing is called
 * here), next to what the reporter confirmed. Sample data is labelled as such, never as AI.
 */
export function AiDescription({ report }: { readonly report: SpotReport }) {
  const { t, language } = useI18n();
  const { ai, confirmed, voiceNote } = report;
  const isSample = ai?.source === "sample";

  return (
    <section aria-labelledby="ai-heading" className="card flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ai-heading" className="flex items-center gap-2 text-lg font-bold">
          <Icon name="sparkle" className="h-5 w-5" />
          {isSample ? t("aiSampleTitle") : t("aiDescriptionTitle")}
        </h2>
        {ai && (
          <span className="chip bg-ink/[0.06] font-medium">
            {t("aiConfidenceValue", { level: LOW_MEDIUM_HIGH_LABELS[ai.confidence][language] })}
          </span>
        )}
      </div>

      {ai ? (
        <>
          <div className="flex flex-col gap-1">
            <p className="text-lg font-bold leading-snug">{ai.title[language]}</p>
            <p className="text-[15px] leading-relaxed text-ink/80">{ai.reason[language]}</p>
          </div>
          {ai.wasteTypes.length > 0 && <TypeChips types={ai.wasteTypes} />}
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div className="flex flex-col">
              <dt className="text-xs font-medium text-muted">{t("aiAmount")}</dt>
              <dd className="font-semibold">{AMOUNT_LABELS[ai.amount][language]}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-xs font-medium text-muted">{t("aiAnimalRisk")}</dt>
              <dd className="font-semibold first-letter:uppercase">{LOW_MEDIUM_HIGH_LABELS[ai.animalRisk][language]}</dd>
            </div>
            {ai.hazardDetail !== "none" && (
              <div className="flex flex-col sm:col-span-2">
                <dt className="text-xs font-medium text-muted">{t("aiHazardDetail")}</dt>
                <dd className="flex items-center gap-1.5 font-semibold text-danger">
                  <Icon name="hazard" className="h-4 w-4" />
                  <span className="inline-block first-letter:uppercase">{HAZARD_DETAIL_LABELS[ai.hazardDetail][language]}</span>
                </dd>
              </div>
            )}
          </dl>
        </>
      ) : (
        <p className="text-sm text-muted">{t("aiNoDescription")}</p>
      )}

      {confirmed && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Icon name="check" className="h-4 w-4" />
            {t("reporterConfirmed")}
          </p>
          {confirmed.wastePresent ? <TypeChips types={confirmed.wasteTypes} /> : <p className="text-sm">{t("reporterSaidNoWaste")}</p>}
        </div>
      )}

      {voiceNote && (
        <blockquote className="rounded-lg border-s-4 border-ink bg-ink/[0.04] px-3 py-2 text-sm">
          <p className="flex items-center gap-1 font-semibold">
            <Icon name="mic" className="h-4 w-4" />
            {t("voiceFromReporter")}
            <span className="font-normal text-muted">· {t("voiceMachineTranslated")}</span>
          </p>
          <p dir="auto">{(language === "ar" ? voiceNote.ar : voiceNote.en) ?? voiceNote.original}</p>
        </blockquote>
      )}

      {ai && <p className="text-xs text-muted">{isSample ? t("aiSampleNote") : t("aiStoredNote")}</p>}
    </section>
  );
}
