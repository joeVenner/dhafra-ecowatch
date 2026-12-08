"use client";

import { useI18n } from "@/lib/i18n/i18n-provider";
import { AMOUNT_LABELS, WASTE_TYPE_LABELS } from "@/lib/i18n/messages";
import { AMOUNTS, WASTE_TYPES, type Amount, type WasteType } from "@/lib/rules/types";

export interface EditableLabels {
  readonly wastePresent: boolean;
  readonly wasteTypes: readonly WasteType[];
  readonly amount: Amount;
}

const chip =
  "min-h-11 rounded-lg border px-3.5 text-[15px] font-medium transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus";
const chipOn = "border-ink bg-ink text-sand";
const chipOff = "border-line-strong bg-paper text-ink hover:bg-sand-deep";

/** Lets the reporter correct the AI suggestion with taps only (no typing). */
export function LabelEditor({ value, onChange }: { readonly value: EditableLabels; readonly onChange: (next: EditableLabels) => void }) {
  const { t, language } = useI18n();

  const toggleType = (type: WasteType) => {
    const has = value.wasteTypes.includes(type);
    const wasteTypes = has ? value.wasteTypes.filter((item) => item !== type) : [...value.wasteTypes, type];
    onChange({ ...value, wasteTypes });
  };

  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 text-lg font-bold">{t("wasteFound")}</legend>
        <div className="flex gap-3">
          {[true, false].map((option) => (
            <button
              key={String(option)}
              type="button"
              aria-pressed={value.wastePresent === option}
              onClick={() => onChange(option ? { ...value, wastePresent: true } : { wastePresent: false, wasteTypes: [], amount: "none" })}
              className={`${chip} min-w-24 ${value.wastePresent === option ? chipOn : chipOff}`}
            >
              {option ? t("yes") : t("no")}
            </button>
          ))}
        </div>
      </fieldset>

      {value.wastePresent && (
        <>
          <fieldset>
            <legend className="mb-2 text-lg font-bold">{t("wasteTypes")}</legend>
            <div className="flex flex-wrap gap-2">
              {WASTE_TYPES.map((type) => {
                const isOn = value.wasteTypes.includes(type);
                return (
                  <button key={type} type="button" aria-pressed={isOn} onClick={() => toggleType(type)} className={`${chip} ${isOn ? chipOn : chipOff}`}>
                    {WASTE_TYPE_LABELS[type][language]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-lg font-bold">{t("amount")}</legend>
            <div className="flex flex-wrap gap-2">
              {AMOUNTS.filter((amount) => amount !== "none").map((amount) => (
                <button
                  key={amount}
                  type="button"
                  aria-pressed={value.amount === amount}
                  onClick={() => onChange({ ...value, amount })}
                  className={`${chip} ${value.amount === amount ? chipOn : chipOff}`}
                >
                  {AMOUNT_LABELS[amount][language]}
                </button>
              ))}
            </div>
          </fieldset>
        </>
      )}
    </div>
  );
}
