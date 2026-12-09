"use client";

import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import type { TeamMember } from "@/lib/supervise/supervise";
import { loadScore, workersByLoad, workerState, type WorkerState } from "@/lib/supervise/workload";
import { useMemberName } from "./team-list";

export const WORKER_STATE_LABELS: Readonly<Record<WorkerState, MessageKey>> = {
  free: "workerStateFree",
  queued: "workerStateQueued",
  busy: "workerStateBusy",
};

/** Written out on every card; the colour only repeats the word. */
const STATE_CHIP: Readonly<Record<WorkerState, string>> = {
  free: "bg-leaf/10 text-leaf",
  queued: "bg-warn/25 text-ink",
  busy: "bg-dune/10 text-dune",
};

/** Every worker's load at a glance, least busy first: who is free, who has work waiting, who is cleaning. */
export function WorkloadBoard({ team }: { readonly team: readonly TeamMember[] }) {
  const { t, language } = useI18n();
  const nameOf = useMemberName();
  const number = (value: number) => value.toLocaleString(language === "ar" ? "ar-AE" : "en-AE");
  const workers = workersByLoad(team);
  const counts = { free: 0, queued: 0, busy: 0 };
  for (const worker of workers) {
    counts[workerState(worker)] += 1;
  }
  const heaviest = Math.max(1, ...workers.map(loadScore));

  return (
    <section aria-labelledby="workload-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="workload-heading" className="text-xl font-bold">
          {t("workloadTitle")}
        </h2>
        {workers.length > 0 && (
          <p className="text-sm text-muted">{t("workloadCounts", { free: number(counts.free), queued: number(counts.queued), busy: number(counts.busy) })}</p>
        )}
      </div>
      {workers.length === 0 ? (
        <p className="rounded-xl bg-paper p-4 text-sm ring-1 ring-line">{t("workloadEmpty")}</p>
      ) : (
        // A table: one short row per worker, so a large team still fits above the spots.
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[34rem] text-sm">
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-start font-semibold">{t("workloadWorker")}</th>
                <th scope="col" className="px-2 py-2.5 text-start font-semibold">{t("workloadStatus")}</th>
                <th scope="col" className="px-2 py-2.5 text-end font-semibold">{t("workloadStatCleaning")}</th>
                <th scope="col" className="px-2 py-2.5 text-end font-semibold">{t("workloadStatWaiting")}</th>
                <th scope="col" className="px-2 py-2.5 text-end font-semibold">{t("workloadStatToday")}</th>
                <th scope="col" className="px-2 py-2.5 text-end font-semibold">{t("workloadStatWeek")}</th>
                <th scope="col" className="w-28 px-4 py-2.5 text-start font-semibold">{t("workloadLoad")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {workers.map((worker) => {
                const state = workerState(worker);
                return (
                  <tr key={worker.id}>
                    <th scope="row" className="max-w-56 px-4 py-2.5 text-start font-semibold">
                      <bdi className="block truncate" title={nameOf(worker)}>
                        {nameOf(worker)}
                      </bdi>
                    </th>
                    <td className="px-2 py-2.5">
                      <span className={`chip whitespace-nowrap ${STATE_CHIP[state]}`}>{t(WORKER_STATE_LABELS[state])}</span>
                    </td>
                    <td className="px-2 py-2.5 text-end font-bold num">{number(worker.claimed)}</td>
                    <td className="px-2 py-2.5 text-end font-bold num">{number(worker.assignedOpen)}</td>
                    <td className="px-2 py-2.5 text-end font-bold num">{number(worker.cleanedToday)}</td>
                    <td className="px-2 py-2.5 text-end font-bold num">{number(worker.cleaned7d)}</td>
                    <td className="px-4 py-2.5">
                      {/* Load now: cleaning counts double, as in the order the AI is given. The numbers beside it carry the meaning. */}
                      <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-ink/10">
                        <span className="block h-full rounded-full bg-ink/70" style={{ width: `${(loadScore(worker) / heaviest) * 100}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
