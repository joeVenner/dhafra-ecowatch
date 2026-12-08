"use client";

import { ROLE_LABEL_KEYS } from "@/components/auth/role-label";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { TeamMember } from "@/lib/supervise/supervise";

/** A worker's display name: nickname, else email, else "worker (invite code)". */
export function useMemberName(): (member: TeamMember) => string {
  const { t } = useI18n();
  return (member) => member.nickname ?? member.email ?? t("workerWithoutAccount");
}

/** Active workers and their current load, so work can be spread fairly. */
export function TeamList({ team }: { readonly team: readonly TeamMember[] }) {
  const { t } = useI18n();
  const nameOf = useMemberName();
  return (
    <section aria-labelledby="team-heading" className="flex flex-col gap-3">
      <h2 id="team-heading" className="text-xl font-bold">
        {t("teamTitle")}
      </h2>
      {team.length === 0 ? (
        <p>{t("teamEmpty")}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {team.map((member) => (
            <li key={member.id} className="card flex flex-col gap-1 p-3">
              <p className="font-bold">
                <bdi>{nameOf(member)}</bdi>
              </p>
              <p className="text-sm">{t(ROLE_LABEL_KEYS[member.role])}</p>
              <p className="text-sm">
                {t("teamAssigned", { count: member.assignedOpen })} · {t("teamWorking", { count: member.claimed })} · {t("teamCleaned", { count: member.cleaned7d })}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
