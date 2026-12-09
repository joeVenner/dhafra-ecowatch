"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback } from "react";
import { ROLE_LABEL_KEYS } from "@/components/auth/role-label";
import { SampleNote } from "@/components/insights/sample-note";
import { TrendChart } from "@/components/insights/trend-chart";
import { Icon, type IconName } from "@/components/nav/icons";
import { OverviewTiles } from "@/components/panels/admin/overview-tiles";
import { getOverview } from "@/lib/admin/client-api";
import { ADMIN_ROLES, REVIEW_ROLES, type Role } from "@/lib/auth/roles";
import { getInsights } from "@/lib/insights/client-api";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { getSupervise } from "@/lib/supervise/client-api";
import { useStaff } from "../console-shell";
import { PageHeading } from "../page-heading";
import { useLoaded } from "../use-loaded";

const MAIN_JOB: Readonly<Record<Role, { readonly href: string; readonly label: MessageKey; readonly icon: IconName }>> = {
  reporter: { href: "/console", label: "consoleOverview", icon: "grid" },
  responder: { href: "/console/work", label: "consoleWork", icon: "broom" },
  supervisor: { href: "/console/team", label: "consoleTeam", icon: "users" },
  admin: { href: "/console/activity", label: "consoleActivity", icon: "clock" },
};

const HOURS_PER_DAY = 24;

interface ActionCard {
  readonly href: string;
  readonly icon: IconName;
  readonly text: string;
  readonly count: number;
}

/** Live counts that need a worker admin (review queue, unassigned spots). Skipped for other roles. */
function useReviewerCounts(role: Role, token: string) {
  const isReviewer = REVIEW_ROLES.includes(role);
  const load = useCallback((value: string) => (isReviewer ? getSupervise(value) : Promise.resolve(null)), [isReviewer]);
  return useLoaded(load, token);
}

function useAdminOverview(role: Role, token: string) {
  const isAdmin = ADMIN_ROLES.includes(role);
  const load = useCallback((value: string) => (isAdmin ? getOverview(value) : Promise.resolve(null)), [isAdmin]);
  return useLoaded(load, token);
}

const loadInsights = () => getInsights();

/**
 * Console home for every staff role: the headline numbers, a 14-day trend, and cards for
 * what waits for this person. Admins also see the live staff totals.
 */
export function OverviewSection() {
  const { t, language } = useI18n();
  const { me, token } = useStaff();
  const insights = useLoaded(loadInsights, token);
  const superviseLoad = useReviewerCounts(me.role, token);
  const overviewLoad = useAdminOverview(me.role, token);
  const supervise = superviseLoad.data;
  const mainJob = MAIN_JOB[me.role];
  const overview = overviewLoad.data;

  const locale = language === "ar" ? "ar-AE" : "en-AE";
  const number = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1 });
  const dayLabel = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });

  const actions: ActionCard[] = [];
  if (supervise) {
    actions.push({ href: "/console/review", icon: "inbox", text: t("consoleToReview", { count: number(supervise.review.length) }), count: supervise.review.length });
    const unassigned = supervise.spots.filter((spot) => spot.assignedTo === null).length;
    actions.push({ href: "/console/assign", icon: "pin", text: t("consoleToAssign", { count: number(unassigned) }), count: unassigned });
  }
  const data = insights.data;
  // Admins also get the live staff totals below, which already count spots and reports.
  const spotTiles: readonly (readonly [MessageKey, string])[] =
    data && !overview
      ? [
          ["tileOpen", number(data.totals.open)],
          ["tileInProgress", number(data.totals.inProgress)],
          ["tileCleaned", number(data.totals.cleaned)],
          ["tileReports", number(data.totals.reports)],
        ]
      : [];
  const tiles: readonly (readonly [MessageKey, string])[] = data
    ? [
        ...spotTiles,
        ["statKg", number(data.totals.kgRemoved)],
        ["statBags", number(data.totals.bagsFilled)],
        [
          "statMedianClean",
          data.medianHoursToClean === null
            ? t("notYet")
            : data.medianHoursToClean < 48
              ? t("durationHours", { value: number(data.medianHoursToClean) })
              : t("durationDays", { value: number(data.medianHoursToClean / HOURS_PER_DAY) }),
        ],
      ]
    : [];

  return (
    <>
      <section className="relative overflow-hidden rounded-2xl shadow-lift">
        <Image src="/illustrations/console.webp" width={1200} height={800} alt="" priority className="h-40 w-full object-cover sm:h-56" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/85 to-transparent p-4 pt-12 text-sand">
          <p className="text-sm font-bold">{t(ROLE_LABEL_KEYS[me.role])}</p>
          <p className="text-2xl font-extrabold">{t("consoleGreeting")}</p>
        </div>
      </section>

      <PageHeading title={t("consoleOverview")} lead={t("consoleOverviewLead")} status={insights.isLoading ? "loading" : null} error={insights.error ?? superviseLoad.error ?? overviewLoad.error} />

      <section aria-labelledby="needs-you-heading" className="flex flex-col gap-3">
        <h2 id="needs-you-heading" className="text-xl font-bold">
          {t("consoleQuickActions")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {actions.map((action) => (
            <li key={action.href}>
              <Link
                href={action.href}
                className={`card flex min-h-20 items-center gap-3 p-4 font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  action.count > 0 ? "" : "opacity-70"
                }`}
              >
                <Icon name={action.icon} className="h-7 w-7 shrink-0" />
                <span className="flex-1">{action.text}</span>
                <Icon name="chevron" className="h-4 w-4 text-muted" />
              </Link>
            </li>
          ))}
          <li>
            {/* The main job of each role: workers clean, worker admins watch their team, admins watch everything. */}
            <Link
              href={mainJob.href}
              className="flex min-h-20 items-center gap-3 rounded-2xl bg-ink p-4 font-semibold text-sand shadow-soft transition-colors hover:bg-ink-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Icon name={mainJob.icon} className="h-7 w-7 shrink-0" />
              <span className="flex-1">{t(mainJob.label)}</span>
              <Icon name="chevron" className="h-4 w-4" />
            </Link>
          </li>
        </ul>
      </section>

      {data && (
        <>
          <section aria-labelledby="headline-heading" className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <h2 id="headline-heading" className="text-xl font-bold">
                {t("consoleHeadline")}
              </h2>
              <SampleNote count={data.totals.sampleSpots} />
            </div>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {tiles.map(([label, value]) => (
                <div key={label} className="card flex flex-col gap-1 p-3">
                  <dt className="text-sm font-semibold">{t(label)}</dt>
                  <dd className="text-3xl font-extrabold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="trend-heading" className="card flex flex-col gap-3 p-4">
            <h2 id="trend-heading" className="text-lg font-bold">
              {t("consoleTrendTitle")}
            </h2>
            <TrendChart
              days={data.reportsByDay.map((day, index) => ({
                key: day.date,
                label: dayLabel(day.date),
                first: day.count,
                second: data.cleanedByDay[index]?.count ?? 0,
              }))}
              firstLabel={t("tileReports")}
              secondLabel={t("legendCleaned")}
              formatValue={number}
            />
          </section>
        </>
      )}

      {overview && <OverviewTiles totals={overview.totals} />}
    </>
  );
}
