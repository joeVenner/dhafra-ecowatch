"use client";

import Image from "next/image";
import { Icon } from "@/components/nav/icons";
import { CAMEL_FACTS, HEADLINE_FACT, type CamelFact, type FactVisual } from "@/lib/content/camel-facts";
import { useI18n } from "@/lib/i18n/i18n-provider";

/**
 * "Source: name" with a visible new-tab mark. The link stays inline so a long name wraps like
 * text; vertical padding on the inline box gives it a 44 px tall tap area without moving
 * the layout. The sources are in English.
 */
function SourceLink({ fact, tone = "plain" }: { readonly fact: CamelFact; readonly tone?: "plain" | "onDark" }) {
  const { t, language } = useI18n();
  const isOnDark = tone === "onDark";
  return (
    <p className={`text-xs leading-5 ${isOnDark ? "text-sand/90" : "text-muted"}`}>
      {t("factSource")}{" "}
      <a
        href={fact.source.url}
        target="_blank"
        rel="noopener noreferrer"
        hrefLang="en"
        className={`link py-[13px] font-medium ${isOnDark ? "text-sand decoration-sand/60 focus-visible:outline-sand" : ""}`}
      >
        {fact.source.name[language]}
        <Icon name="external" className="ms-1 inline h-3.5 w-3.5 align-[-2px]" />
        <span className="sr-only"> ({t("opensNewTab")})</span>
      </a>
    </p>
  );
}

/** A picture of the fact's own numbers; the figure and sentence beside it carry the meaning. */
function FactPicture({ visual }: { readonly visual: FactVisual }) {
  if (visual.kind === "dots") {
    return (
      <div aria-hidden="true" className="grid w-full max-w-60 grid-cols-[repeat(20,minmax(0,1fr))] gap-[3px]">
        {Array.from({ length: visual.of }, (_, index) => (
          <span key={index} className={`aspect-square w-full rounded-full ${index < visual.filled ? "bg-dune" : "bg-ink/15"}`} />
        ))}
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="h-2.5 w-full overflow-hidden rounded-full bg-ink/10">
      <span className="block h-full rounded-full bg-dune" style={{ width: `${(visual.part / visual.whole) * 100}%` }} />
    </div>
  );
}

/**
 * Why the app exists, in published numbers with their sources (lib/content/camel-facts.ts).
 * Every figure links to where it comes from; none is derived or estimated by us.
 */
export function WhyItMatters() {
  const { t, language } = useI18n();
  // The picture stretches to the height of the facts beside it, so both columns start and end together.
  return (
    <section aria-labelledby="why-heading" className="grid gap-8 md:grid-cols-[1fr_1.05fr] md:items-stretch md:gap-12">
      <div className="relative min-h-72 overflow-hidden rounded-3xl shadow-lift sm:min-h-80">
        <Image
          src="/illustrations/facts-camel.webp"
          width={1200}
          height={800}
          alt={t("factsImageAlt")}
          sizes="(min-width: 768px) 45vw, 100vw"
          className="absolute inset-0 h-full w-full object-cover"
        />
        {/* The headline figure sits on the art; the darker scrim keeps it readable over the pale bag (RTL). */}
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-linear-to-t from-ink/90 via-ink/70 to-transparent p-5 pt-20 text-sand">
          <p className="text-5xl font-extrabold tracking-tight num md:text-7xl">{HEADLINE_FACT.value[language]}</p>
          <p className="max-w-sm text-sm font-medium md:text-base">{HEADLINE_FACT.label[language]}</p>
          <SourceLink fact={HEADLINE_FACT} tone="onDark" />
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-dune">{t("whyEyebrow")}</p>
          <h2 id="why-heading" className="text-3xl font-extrabold leading-tight md:text-4xl">
            {t("whyTitle")}
          </h2>
          <p className="max-w-prose text-base text-ink/80">{t("whyIntro")}</p>
        </div>
        {/* role="list": Safari drops list semantics when list-style is none. */}
        <ul role="list" className="grid gap-3 sm:grid-cols-2">
          {CAMEL_FACTS.map((fact) => (
            <li key={fact.id} className="flex flex-col gap-2 rounded-2xl bg-paper p-4 ring-1 ring-line">
              <p className="text-3xl font-extrabold tracking-tight num text-dune lg:text-[2rem]">{fact.value[language]}</p>
              {fact.visual && <FactPicture visual={fact.visual} />}
              <p className="text-sm">{fact.label[language]}</p>
              <div className="mt-auto">
                <SourceLink fact={fact} />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
