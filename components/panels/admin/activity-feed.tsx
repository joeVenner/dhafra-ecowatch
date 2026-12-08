"use client";

import { ROLE_LABEL_KEYS } from "@/components/auth/role-label";
import type { ActivityEntry } from "@/lib/admin/overview";
import { isRole } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { isolateLtr } from "@/lib/i18n/bidi";
import type { MessageKey } from "@/lib/i18n/messages";

const SPOT_STATUS_KEYS: Readonly<Record<string, MessageKey>> = {
  open: "statusOpen",
  claimed: "spotStatusClaimed",
  pending_review: "spotStatusPendingReview",
  cleaned: "statusCleaned",
  flagged: "spotStatusFlagged",
};

/** The latest audited changes in plain words: who changed what, and when. */
export function ActivityFeed({ activity }: { readonly activity: readonly ActivityEntry[] }) {
  const { t, language } = useI18n();
  const locale = language === "ar" ? "ar-AE" : "en-AE";

  const label = (entry: ActivityEntry, value: string | null): string => {
    if (value === null) {
      return "—";
    }
    if (entry.kind === "role") {
      return isRole(value) ? t(ROLE_LABEL_KEYS[value]) : value;
    }
    if (entry.kind === "account") {
      return value === "disabled" ? t("statusDisabled") : t("statusActive");
    }
    const key = SPOT_STATUS_KEYS[value];
    return key ? t(key) : value;
  };

  const describe = (entry: ActivityEntry): string => {
    const subject = entry.subjectEmail ? isolateLtr(entry.subjectEmail) : t("someoneWithoutAccount");
    const values = { subject, from: label(entry, entry.from), to: label(entry, entry.to) };
    if (entry.kind === "role") return t("activityRole", values);
    if (entry.kind === "account") return t("activityAccount", values);
    if (entry.kind === "assign") return entry.to === "none" ? t("activityUnassign") : t("activityAssign", values);
    return t("activitySpot", values);
  };

  return (
    <section aria-labelledby="activity-heading" className="flex flex-col gap-3">
      <h2 id="activity-heading" className="text-xl font-bold">
        {t("activityTitle")}
      </h2>
      {activity.length === 0 ? (
        <p>{t("activityEmpty")}</p>
      ) : (
        <ol className="card flex flex-col divide-y-2 divide-ink/10 p-0">
          {activity.map((entry) => (
            <li key={entry.id} className="flex flex-col gap-0.5 p-3">
              <span className="font-semibold">{describe(entry)}</span>
              <span className="text-sm">
                {t("activityBy", { actor: entry.actorEmail ? isolateLtr(entry.actorEmail) : t("someoneWithoutAccount") })} · {new Date(entry.at).toLocaleString(locale)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
