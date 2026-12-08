"use client";

import Image from "next/image";
import { CAMEL_FACTS, HEADLINE_FACT, type CamelFact } from "@/lib/content/camel-facts";
import { useI18n } from "@/lib/i18n/i18n-provider";

function SourceLink({ fact }: { readonly fact: CamelFact }) {
  const { t, language } = useI18n();
  return (
    <p className="text-xs text-muted">
      {t("factSource")}{" "}
      <a href={fact.source.url} target="_blank" rel="noopener noreferrer" className="link font-medium">
        {fact.source.name[language]}
        <span className="sr-only"> ({t("opensNewTab")})</span>
      </a>
    </p>
  );
}

/**
 * Why the app exists, in published numbers with their sources (lib/content/camel-facts.ts).
 * Every figure links to where it comes from; none is derived or estimated by us.
 */
export function WhyItMatters() {
  const { t, language } = useI18n();
  return (
    <section aria-labelledby="why-heading" className="grid gap-8 md:grid-cols-[1fr_1.05fr] md:items-center md:gap-12">
      <figure className="relative overflow-hidden rounded-3xl shadow-[var(--shadow-lift)]">
        <Image
          src="/illustrations/facts-camel.webp"
          width={1200}
          height={800}
          alt={t("factsImageAlt")}
          sizes="(min-width: 768px) 45vw, 100vw"
          className="h-64 w-full object-cover sm:h-80 md:h-[30rem]"
        />
        <figcaption className="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-linear-to-t from-ink/85 via-ink/50 to-transparent p-5 pt-16 text-sand">
          <span className="text-4xl font-extrabold num md:text-5xl">{HEADLINE_FACT.value[language]}</span>
          <span className="max-w-sm text-sm font-medium md:text-base">{HEADLINE_FACT.label[language]}</span>
        </figcaption>
      </figure>

      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-dune">{t("whyEyebrow")}</p>
          <h2 id="why-heading" className="text-3xl font-extrabold leading-tight md:text-4xl">
            {t("whyTitle")}
          </h2>
          <p className="max-w-prose text-base text-ink/80">{t("whyIntro")}</p>
          <SourceLink fact={HEADLINE_FACT} />
        </div>
        <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {CAMEL_FACTS.map((fact) => (
            <li key={fact.id} className="flex flex-col gap-1.5 border-t border-line pt-4">
              <p className="text-2xl font-extrabold num text-ink md:text-3xl">{fact.value[language]}</p>
              <p className="text-sm">{fact.label[language]}</p>
              <SourceLink fact={fact} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
