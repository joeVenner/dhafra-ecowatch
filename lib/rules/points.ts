import type { BilingualText } from "./types";

/** Points and badges (spec section 9.3). */

export const POINTS = {
  confirmedReport: 10,
  reportedSpotCleaned: 50,
  verifiedCleanup: 20,
} as const;

export type PointsEvent = keyof typeof POINTS;

export function pointsFor(event: PointsEvent): number {
  return POINTS[event];
}

export interface UserStats {
  readonly confirmedReports: number;
  readonly verifiedCleanups: number;
  readonly points: number;
}

export type BadgeId = "dune_guardian" | "camel_friend" | "hero_of_al_dhafra";

export interface Badge {
  readonly id: BadgeId;
  readonly name: BilingualText;
}

interface BadgeRule extends Badge {
  readonly isEarned: (stats: UserStats) => boolean;
}

const BADGE_RULES: readonly BadgeRule[] = [
  {
    id: "dune_guardian",
    name: { en: "Dune Guardian", ar: "حارس الكثبان" },
    isEarned: (stats) => stats.confirmedReports >= 5,
  },
  {
    id: "camel_friend",
    name: { en: "Camel Friend", ar: "صديق الإبل" },
    isEarned: (stats) => stats.verifiedCleanups >= 1,
  },
  {
    id: "hero_of_al_dhafra",
    name: { en: "Hero of Al Dhafra", ar: "بطل الظفرة" },
    isEarned: (stats) => stats.points >= 300,
  },
];

export function earnedBadges(stats: UserStats): readonly Badge[] {
  return BADGE_RULES.filter((rule) => rule.isEarned(stats)).map(({ id, name }) => ({ id, name }));
}
