import type { Language } from "@/lib/i18n/messages";

/**
 * Facts on the landing page, each with its source. Checked against the source on 8 Dec 2026
 * and the wording re-checked on 9 Dec (see docs/decisions.md). Do not add a number without a source, and never derive one: there
 * is no published count of camels killed per year by litter, so we do not show one.
 */

type Bilingual = Readonly<Record<Language, string>>;

export interface FactSource {
  readonly name: Bilingual;
  readonly url: string;
}

/**
 * A small picture of a fact's own numbers (no new figure is printed): a 10 x 10 grid with some
 * dots filled, or a bar showing part of a whole.
 */
export type FactVisual =
  | { readonly kind: "dots"; readonly filled: number; readonly of: 100 }
  | { readonly kind: "share"; readonly part: number; readonly whole: number };

export interface CamelFact {
  readonly id: string;
  readonly visual?: FactVisual;
  readonly value: Bilingual;
  readonly label: Bilingual;
  readonly source: FactSource;
}

const STUDY: FactSource = {
  name: {
    en: "Eriksen, Lusher, Nixon & Wernery, Journal of Arid Environments, 2021",
    ar: "إريكسن ولوشر ونيكسون وويرنري، مجلة البيئات الجافة، 2021",
  },
  url: "https://doi.org/10.1016/j.jaridenv.2020.104374",
};

const STUDY_REPORT: FactSource = {
  name: { en: "Science News, December 2020, on the same study", ar: "ساينس نيوز، ديسمبر 2020، عن الدراسة نفسها" },
  url: "https://www.sciencenews.org/article/camel-eating-plastic-trash-waste-deadly-masses",
};

/** The headline fact, shown large on the picture. */
export const HEADLINE_FACT: CamelFact = {
  id: "weight",
  value: { en: "Up to 64 kg", ar: "حتى 64 كغ" },
  label: {
    en: "of plastic in a single camel's stomach, among five camels the researchers weighed.",
    ar: "من البلاستيك في معدة جمل واحد، ضمن خمسة إبل وزنها الباحثون.",
  },
  source: STUDY_REPORT,
};

export const CAMEL_FACTS: readonly CamelFact[] = [
  {
    id: "share",
    value: { en: "About 1%", ar: "نحو 1%" },
    label: {
      en: "of camel deaths in the UAE are estimated to be caused by swallowed plastic, mostly plastic bags.",
      ar: "من نفوق الإبل في الإمارات يُقدَّر أن سببه بلاستيك ابتلعته، معظمه أكياس بلاستيكية.",
    },
    source: STUDY,
    visual: { kind: "dots", filled: 1, of: 100 },
  },
  {
    id: "examined",
    value: { en: "300 of 30,000", ar: "300 من 30,000" },
    label: {
      en: "dead camels examined by a Dubai veterinary laboratory since 2008 had guts packed with plastic.",
      ar: "من الإبل النافقة التي فحصها مختبر بيطري في دبي منذ 2008 كانت أمعاؤها ممتلئة بالبلاستيك.",
    },
    source: STUDY_REPORT,
  },
  {
    id: "herd",
    value: { en: "122,977", ar: "122,977" },
    label: {
      en: "camels live in Al Dhafra, out of 476,082 across Abu Dhabi emirate.",
      ar: "جملاً تعيش في الظفرة، من أصل 476,082 في إمارة أبوظبي.",
    },
    visual: { kind: "share", part: 122_977, whole: 476_082 },
    source: {
      name: { en: "Abu Dhabi Agriculture and Food Safety Authority, 2024, via Gulf News", ar: "هيئة أبوظبي للزراعة والسلامة الغذائية، 2024، عبر غلف نيوز" },
      url: "https://gulfnews.com/uae/world-camel-day-camel-population-in-abu-dhabi-increased-to-nearly-476000-1.103234048",
    },
  },
  {
    id: "bags",
    value: { en: "364 million", ar: "364 مليون" },
    label: {
      en: "single-use plastic bags saved in Abu Dhabi since the ban began on 1 June 2022.",
      ar: "كيس بلاستيكي أحادي الاستخدام وُفِّر في أبوظبي منذ بدء الحظر في 1 يونيو 2022.",
    },
    source: {
      name: { en: "Environment Agency – Abu Dhabi, via the Abu Dhabi Media Office", ar: "هيئة البيئة – أبوظبي، عبر المكتب الإعلامي لأبوظبي" },
      url: "https://www.mediaoffice.abudhabi/en/environment/environment-agency-abu-dhabi-records-reduction-of-364m-plastic-bags-and-collection-of-130m-plastic-bottles-from-150-reverse-vending-machines-and-direct-sources/",
    },
  },
];
