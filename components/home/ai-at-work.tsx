"use client";

import Image from "next/image";
import Link from "next/link";
import { useAiTrust } from "@/components/ai-trust/use-ai-trust";
import { Icon, type IconName } from "@/components/nav/icons";
import { shareOrNull } from "@/lib/ai-trust/aggregate";
import { AI_EXAMPLE } from "@/lib/content/ai-example";
import { isolateLtr } from "@/lib/i18n/bidi";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { AMOUNT_LABELS, LOW_MEDIUM_HIGH_LABELS, WASTE_TYPE_LABELS, type MessageKey } from "@/lib/i18n/messages";

const STEPS: readonly { readonly icon: IconName; readonly title: MessageKey; readonly body: MessageKey }[] = [
  { icon: "sparkle", title: "aiStepSeeTitle", body: "aiStepSee" },
  { icon: "eyeoff", title: "aiStepCheckTitle", body: "aiStepCheck" },
  { icon: "mic", title: "aiStepListenTitle", body: "aiStepListen" },
  { icon: "up", title: "aiStepRankTitle", body: "aiStepRank" },
  { icon: "check", title: "aiStepVerifyTitle", body: "aiStepVerify" },
];

/** The example photo with the AI's own boxes; a scan line sweeps once per loop when motion is allowed. */
function ExamplePhoto() {
  const { t, language } = useI18n();
  return (
    <figure className="flex flex-col gap-3">
      <div dir="ltr" className="ai-scan relative aspect-square overflow-hidden rounded-3xl ring-1 ring-sand/15">
        <Image src={AI_EXAMPLE.photo} alt={t("aiExampleAlt")} fill sizes="(min-width: 1024px) 34rem, 100vw" className="object-cover" />
        {AI_EXAMPLE.boxes.map((box, index) => (
          <div
            key={box.label}
            aria-hidden="true"
            className="ai-box absolute rounded-md border-2 border-warn shadow-[0_0_0_1px_rgb(0_0_0/0.35)]"
            style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%`, animationDelay: `${0.6 + index * 0.5}s` }}
          >
            <span className="absolute -top-7 start-0 rounded bg-warn px-1.5 py-0.5 text-xs font-bold text-ink">{box.label}</span>
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-sand/[0.07] p-4 ring-1 ring-sand/15">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-sand/70">
          <Icon name="sparkle" className="h-3.5 w-3.5" />
          {t("aiSuggestion")}
        </p>
        <p className="mt-1 text-lg font-bold">{AI_EXAMPLE.title[language]}</p>
        <p className="text-sm text-sand/80">{AI_EXAMPLE.reason[language]}</p>
        <ul role="list" className="mt-3 flex flex-wrap gap-1.5 text-xs font-semibold">
          {AI_EXAMPLE.wasteTypes.map((type) => (
            <li key={type} className="chip bg-sand text-ink">
              {WASTE_TYPE_LABELS[type][language]}
            </li>
          ))}
          <li className="chip bg-sand/15 text-sand">{AMOUNT_LABELS[AI_EXAMPLE.amount][language]}</li>
          <li className="chip bg-danger text-white">{`${t("aiAnimalRisk")}: ${LOW_MEDIUM_HIGH_LABELS[AI_EXAMPLE.animalRisk][language]}`}</li>
        </ul>
      </div>
      <figcaption className="text-xs text-sand/70">{t("aiExampleCaption", { model: isolateLtr(AI_EXAMPLE.model), date: isolateLtr(AI_EXAMPLE.recordedOn) })}</figcaption>
    </figure>
  );
}

/** Live totals from /api/ai-trust: real reports only, a rate only once enough exist. */
function LiveNumbers() {
  const { t, language } = useI18n();
  const state = useAiTrust();
  if (state.kind !== "ready") {
    // Holds the space so the band does not jump when the totals arrive.
    return <div aria-hidden="true" className="min-h-[6.5rem]" />;
  }
  const { photos, confirmations, minSample } = state.trust;
  const locale = language === "ar" ? "ar-AE" : "en-AE";
  const number = (value: number) => value.toLocaleString(locale);
  const accepted = shareOrNull(confirmations.acceptedUnchanged, confirmations.count);
  return (
    <dl className="grid grid-cols-2 gap-3">
      <div className="rounded-2xl bg-sand/[0.07] p-4 ring-1 ring-sand/15">
        <dt className="text-sm text-sand/75">{t("aiLivePhotos")}</dt>
        <dd className="text-3xl font-extrabold num">{number(photos.count)}</dd>
      </div>
      <div className="rounded-2xl bg-sand/[0.07] p-4 ring-1 ring-sand/15">
        <dt className="text-sm text-sand/75">{t("aiLiveAccepted")}</dt>
        <dd>
          {accepted === null ? (
            <span className="text-sm font-semibold">{t("aiTrustCollecting", { count: number(confirmations.count), min: number(minSample) })}</span>
          ) : (
            <>
              <span className="block text-3xl font-extrabold num">{number(accepted)}%</span>
              <span className="text-sm text-sand/75 num">
                {t("aiTrustOfTotal", { part: number(confirmations.acceptedUnchanged), total: number(confirmations.count) })}
              </span>
            </>
          )}
        </dd>
      </div>
    </dl>
  );
}

/**
 * The landing page's AI section: what the AI does at each step, one real answer from the
 * production model on an example photo, and live totals linking to the full panel (/ai).
 * A dark full-width band so it stands apart; the boxes reveal once and the scan line loops
 * only when motion is allowed (and stops with the Pause button).
 */
export function AiAtWork() {
  const { t } = useI18n();
  return (
    <section aria-labelledby="ai-at-work-heading" className="full-bleed relative bg-ink text-sand">
      {/* The glow is clipped by its own wrapper, so the section can keep the photo sticky. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 end-[-10%] h-[36rem] w-[36rem] rounded-full bg-warn/15 blur-3xl" />
      </div>
      <div className="relative mx-auto grid max-w-5xl gap-10 px-4 py-14 md:py-20 lg:grid-cols-[1.05fr_1fr] lg:items-start lg:gap-12">
        <div className="flex flex-col gap-5">
          <p className="chip w-fit bg-warn text-ink">
            <Icon name="sparkle" className="h-3.5 w-3.5" />
            {t("aiSectionEyebrow")}
          </p>
          <h2 id="ai-at-work-heading" className="text-3xl font-extrabold leading-tight md:text-4xl rtl:leading-snug">
            {t("aiSectionTitle")}
          </h2>
          <p className="max-w-prose text-base text-sand/80 md:text-lg">{t("aiSectionLead")}</p>
          {/* Two columns of short cards keep the band about half as tall as a single list. */}
          <ol role="list" className="grid gap-3 sm:grid-cols-2">
            {STEPS.map((step) => (
              <li key={step.title} className="flex flex-col gap-1.5 rounded-2xl bg-sand/[0.05] p-4 ring-1 ring-sand/10">
                <h3 className="flex items-center gap-2 font-bold">
                  <Icon name={step.icon} className="h-4 w-4 shrink-0 text-warn" />
                  {t(step.title)}
                </h3>
                <p className="text-sm leading-relaxed text-sand/75">{t(step.body)}</p>
              </li>
            ))}
          </ol>
          <p className="flex items-start gap-2 rounded-2xl border border-warn/40 bg-warn/10 p-4 text-sm font-medium">
            <Icon name="users" className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            {t("aiPeopleInCharge")}
          </p>
        </div>
        {/* The example and the live totals share the second column, balancing the two sides. */}
        <div className="flex flex-col gap-5">
          <ExamplePhoto />
          <LiveNumbers />
          <Link href="/ai" className="btn btn-on-dark w-fit">
            <Icon name="chart" className="h-4 w-4" />
            {t("aiTrustOpenLink")}
          </Link>
        </div>
      </div>
    </section>
  );
}
