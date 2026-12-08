"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getMyReports } from "@/lib/me/client-api";
import type { MyReport, MyReportStatus } from "@/lib/me/reports";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { WASTE_TYPE_LABELS, type MessageKey } from "@/lib/i18n/messages";
import { formatAge } from "@/lib/responders/format";
import { ReportApiError } from "@/lib/report/client-api";
import { getMe } from "@/lib/responders/client-api";
import { getExistingAccessToken } from "@/lib/supabase/browser";
import { Icon, type IconName } from "@/components/nav/icons";

type Activity =
  | { readonly kind: "none" }
  | { readonly kind: "error" }
  | { readonly kind: "ready"; readonly points: number; readonly reports: readonly MyReport[]; readonly loadedAt: Date; readonly isAnonymous: boolean };

// Text and a symbol for each status, so the state never depends on colour alone.
const STATUS_DISPLAY: Readonly<Record<MyReportStatus, { readonly key: MessageKey; readonly icon: IconName; readonly className: string }>> = {
  open: { key: "statusOpen", icon: "clock", className: "bg-warn text-ink" },
  in_progress: { key: "statusInProgress", icon: "refresh", className: "bg-ink text-sand" },
  cleaned: { key: "statusCleaned", icon: "check", className: "bg-leaf text-white" },
  checking: { key: "statusChecking", icon: "info", className: "bg-ink/10 text-ink" },
};

const LIST_SEPARATOR = { en: ", ", ar: "، " } as const;

/**
 * The reporter's points and report history (US-6). Shown only to someone who already has
 * a session: a first visit never creates an account.
 */
export function MyActivity() {
  const { t, language } = useI18n();
  const [activity, setActivity] = useState<Activity>({ kind: "none" });
  const pathname = usePathname();

  useEffect(() => {
    let isCurrent = true;
    void (async () => {
      // An expired session that cannot refresh is the same as no session: show nothing.
      const token = await getExistingAccessToken().catch(() => null);
      if (!token) {
        return;
      }
      try {
        const [me, reports] = await Promise.all([getMe(token), getMyReports(token)]);
        if (isCurrent) {
          setActivity({ kind: "ready", points: me.points, reports, loadedAt: new Date(), isAnonymous: me.isAnonymous });
        }
      } catch (error) {
        if (error instanceof ReportApiError && error.status === 401) {
          return;
        }
        console.error("[home] could not load activity", error);
        if (isCurrent) {
          setActivity({ kind: "error" });
        }
      }
    })();
    return () => {
      isCurrent = false;
    };
  }, []);

  if (activity.kind === "none") {
    return null;
  }
  if (activity.kind === "error") {
    return (
      <p role="status" className="text-sm">
        {t("myActivityError")}
      </p>
    );
  }

  return (
    <section aria-labelledby="my-activity-title" className="card flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="my-activity-title" className="text-xl font-bold">
          {t("yourReports")}
        </h2>
        <p className="flex items-baseline gap-2 text-base">
          <span>{t("yourPoints")}</span>
          <strong className="text-2xl">{activity.points}</strong>
        </p>
      </div>
      {activity.reports.length === 0 ? (
        <p>{t("noReportsYet")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {activity.reports.map((report, index) => {
            const status = STATUS_DISPLAY[report.status];
            const types = report.wasteTypes.map((type) => WASTE_TYPE_LABELS[type][language]).join(LIST_SEPARATOR[language]);
            return (
              <li key={`${report.reportedAt}-${index}`} className="flex items-start justify-between gap-3 border-t border-ink/10 pt-3 first:border-t-0 first:pt-0">
                <div className="flex flex-col gap-1">
                  <p className="font-semibold">{types || "—"}</p>
                  <p className="text-sm">
                    {formatAge(new Date(report.reportedAt), activity.loadedAt, language)}
                    {report.reportCount > 1 ? ` · ${t("reportsHere", { count: report.reportCount })}` : null}
                  </p>
                </div>
                <span className={`chip shrink-0 ${status.className}`}>
                  <Icon name={status.icon} className="h-3.5 w-3.5" />
                  {t(status.key)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {activity.isAnonymous && pathname !== "/me" && (
        <Link
          href="/me"
          className="btn btn-secondary w-fit"
        >
          {t("savePromptLink")}
        </Link>
      )}
    </section>
  );
}
