"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";

export const ONBOARDING_STORAGE_KEY = "dhafra.onboarding.done";

const CARDS: readonly { readonly title: MessageKey; readonly body: MessageKey; readonly image: string }[] = [
  { title: "onboarding1Title", body: "onboarding1Body", image: "/illustrations/onboard-photo.webp" },
  { title: "onboarding2Title", body: "onboarding2Body", image: "/illustrations/onboard-map.webp" },
  { title: "onboarding3Title", body: "onboarding3Body", image: "/illustrations/onboard-clean.webp" },
];

const button =
  "min-h-12 rounded-xl px-4 font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";

function hasSeenOnboarding(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_STORAGE_KEY) === "1";
  } catch {
    // Storage blocked (private mode): show nothing rather than nag on every visit.
    return true;
  }
}

/**
 * First-visit introduction in three short cards. Inline under the Report button, never a
 * modal: reporting stays one tap away, and Skip ends it for good on this browser.
 */
export function Onboarding({ returnFocusTo }: { readonly returnFocusTo: RefObject<HTMLElement | null> }) {
  const { t } = useI18n();
  // Decided after mount: the server cannot know what this browser has seen.
  const [isVisible, setIsVisible] = useState(false);
  const [index, setIndex] = useState(0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const hasInteracted = useRef(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage once after mount
    setIsVisible(!hasSeenOnboarding());
  }, []);

  useEffect(() => {
    // Move focus only after the person used the buttons, never when the cards first appear.
    if (hasInteracted.current) {
      titleRef.current?.focus();
    }
  }, [index]);

  const finish = () => {
    try {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, "1");
    } catch (error) {
      console.warn("Could not remember onboarding", error);
    }
    setIsVisible(false);
    // The focused button disappears with the cards: hand focus back to the page heading.
    returnFocusTo.current?.focus();
  };

  if (!isVisible) {
    return null;
  }
  const card = CARDS[index];
  const isLast = index === CARDS.length - 1;
  return (
    <section aria-label={t("onboardingLabel")} className="card screen-in flex flex-col gap-3 border-dashed p-4">
      <p className="text-sm font-semibold">{t("onboardingProgress", { current: index + 1, total: CARDS.length })}</p>
      <div className="flex items-start gap-3">
        <Image src={card.image} width={640} height={640} alt="" className="h-20 w-20 shrink-0 rounded-2xl object-cover sm:h-24 sm:w-24" />
        <div className="flex flex-col gap-1">
          <h2 ref={titleRef} tabIndex={-1} className="text-lg font-bold outline-none">
            {t(card.title)}
          </h2>
          <p>{t(card.body)}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={finish} className={`${button} underline underline-offset-4`}>
          {t("onboardingSkip")}
        </button>
        <div className="flex gap-1" aria-hidden="true">
          {CARDS.map((entry, dot) => (
            <span key={entry.title} className={`h-2.5 w-2.5 rounded-full ${dot === index ? "bg-ink" : "bg-ink/25"}`} />
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            if (isLast) {
              finish();
              return;
            }
            hasInteracted.current = true;
            setIndex(index + 1);
          }}
          className={`${button} bg-ink text-sand`}
        >
          {isLast ? t("onboardingDone") : t("onboardingNext")}
        </button>
      </div>
    </section>
  );
}
