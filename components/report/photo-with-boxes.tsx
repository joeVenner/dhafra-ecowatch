"use client";

import type { Box } from "@/lib/ai/schemas";
import { useI18n } from "@/lib/i18n/i18n-provider";

/**
 * The blurred photo with numbered AI boxes (normalised 0..1 coordinates).
 * Each box has a screen-reader label ("Box 1: plastic bag"), per spec 13.
 */
export function PhotoWithBoxes({ src, boxes, alt }: { readonly src: string; readonly boxes: readonly Box[]; readonly alt: string }) {
  const { t } = useI18n();
  return (
    // Boxes are positioned in image coordinates, so this frame is always left-to-right.
    <figure dir="ltr" className="relative overflow-hidden rounded-2xl border-2 border-ink bg-black">
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL, not an optimisable asset */}
      <img src={src} alt={alt} className="block h-auto w-full" />
      <ul aria-label={t("aiSuggestion")}>
        {boxes.map((box, index) => (
          <li
            key={`${index}-${box.label}`}
            aria-label={t("boxLabel", { n: index + 1, label: box.label })}
            className="absolute rounded-md border-[3px] border-warn shadow-[0_0_0_2px_rgba(0,0,0,0.6)]"
            style={{
              left: `${box.x * 100}%`,
              top: `${box.y * 100}%`,
              width: `${box.w * 100}%`,
              height: `${box.h * 100}%`,
            }}
          >
            <span aria-hidden="true" className="absolute -left-[3px] -top-7 rounded bg-warn px-2 text-sm font-bold text-ink">
              {index + 1}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
