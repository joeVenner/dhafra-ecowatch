"use client";

import { useId, useState } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { assignSpot } from "@/lib/supervise/client-api";
import type { MessageKey } from "@/lib/i18n/messages";
import type { AssignableSpot, TeamMember } from "@/lib/supervise/supervise";
import { fieldClass, secondaryButton } from "../styles";
import { SpotSummary } from "./spot-summary";
import { useMemberName } from "./team-list";
import { useRowAction } from "./use-action";

const NONE = "";

function AssignRow({
  spot,
  team,
  token,
  now,
  onChanged,
}: {
  readonly spot: AssignableSpot;
  readonly team: readonly TeamMember[];
  readonly token: string;
  readonly now: Date;
  readonly onChanged: (message: MessageKey | null) => void;
}) {
  const { t } = useI18n();
  const nameOf = useMemberName();
  const headingId = useId();
  const selectId = useId();
  // A draft over the server value. The row is keyed by its server assignee, so it remounts
  // (dropping the draft) whenever the saved value changes, whoever changed it.
  const [draft, setDraft] = useState<string | null>(null);
  const selected = draft ?? spot.assignedTo ?? NONE;
  const isUnchanged = selected === (spot.assignedTo ?? NONE);
  const { isBusy, feedback, run } = useRowAction(onChanged, "assignSaved");
  // Someone assigned earlier may since have been disabled: keep them visible in the list.
  const isAssigneeListed = spot.assignedTo === null || team.some((member) => member.id === spot.assignedTo);

  const save = () => {
    if (isBusy || isUnchanged) {
      return;
    }
    void run(() => assignSpot(token, spot.id, selected === NONE ? null : selected));
  };

  return (
    <li aria-labelledby={headingId} data-spot-id={spot.id} className="card flex flex-col gap-3 p-3">
      <SpotSummary spot={spot} headingId={headingId} now={now} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={selectId} className="text-sm font-semibold">
            {t("assignLabel")}
          </label>
          <select id={selectId} value={selected} onChange={(event) => setDraft(event.target.value)} className={fieldClass}>
            <option value={NONE}>{t("notAssigned")}</option>
            {!isAssigneeListed && spot.assignedTo && <option value={spot.assignedTo}>{t("formerWorker")}</option>}
            {team.map((member) => (
              <option key={member.id} value={member.id}>
                {nameOf(member)}
              </option>
            ))}
          </select>
        </div>
        <button type="button" aria-disabled={isBusy || isUnchanged} onClick={save} className={secondaryButton}>
          {t("assignSave")}
        </button>
      </div>
      <p role="alert" className="min-h-5 text-sm font-semibold text-danger">
        {feedback?.kind === "error" ? t(feedback.message) : null}
      </p>
    </li>
  );
}

/** Open and claimed spots, unassigned first, each with a worker picker. */
export function SpotsToAssign(props: {
  readonly spots: readonly AssignableSpot[];
  readonly team: readonly TeamMember[];
  readonly token: string;
  readonly now: Date;
  readonly onChanged: (message: MessageKey | null) => void;
}) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="assign-heading" className="flex flex-col gap-3">
      <h2 id="assign-heading" className="text-xl font-bold">
        {t("spotsToAssignTitle")}
      </h2>
      <p className="text-sm">{t("spotsToAssignHint")}</p>
      {props.spots.length === 0 ? (
        <p>{t("spotsToAssignEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {props.spots.map((spot) => (
            <AssignRow key={`${spot.id}:${spot.assignedTo ?? ""}`} spot={spot} team={props.team} token={props.token} now={props.now} onChanged={props.onChanged} />
          ))}
        </ul>
      )}
    </section>
  );
}
