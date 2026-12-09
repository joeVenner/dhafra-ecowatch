"use client";

import { useId, useState } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { assignSpot } from "@/lib/supervise/client-api";
import type { MessageKey } from "@/lib/i18n/messages";
import type { AssignableSpot, TeamMember } from "@/lib/supervise/supervise";
import { fieldClass, primaryButton, secondaryButton } from "../styles";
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
    <li aria-labelledby={headingId} data-spot-id={spot.id} className={`card flex flex-col gap-3 p-4 ${spot.assignedTo ? "" : "border-s-4 border-s-warn"}`}>
      <div className="flex items-start justify-between gap-2">
        <SpotSummary spot={spot} headingId={headingId} now={now} />
        {/* Written out, not colour alone: the side stripe only repeats it. */}
        <span className={`chip shrink-0 ${spot.assignedTo ? "bg-leaf/10 text-leaf" : "bg-warn/25 text-ink"}`}>
          {spot.assignedTo ? t("assignedBadge") : t("notAssigned")}
        </span>
      </div>
      {/* On phones the label sits above; the picker shrinks so Save always fits beside it. */}
      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-3">
        <label htmlFor={selectId} className="basis-full text-sm font-semibold sm:basis-auto">
          {t("assignLabel")}
        </label>
        <div className="min-w-0 flex-1">
          <select id={selectId} value={selected} onChange={(event) => setDraft(event.target.value)} className={`${fieldClass} w-full min-w-0 py-2`}>
            <option value={NONE}>{t("notAssigned")}</option>
            {!isAssigneeListed && spot.assignedTo && <option value={spot.assignedTo}>{t("formerWorker")}</option>}
            {team.map((member) => (
              <option key={member.id} value={member.id}>
                {nameOf(member)}
              </option>
            ))}
          </select>
        </div>
        <button type="button" aria-disabled={isBusy || isUnchanged} onClick={save} className={isUnchanged ? secondaryButton : primaryButton}>
          {t("assignSave")}
        </button>
      </div>
      <p role="alert" className={feedback?.kind === "error" ? "text-sm font-semibold text-danger" : "sr-only"}>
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
  const { t, language } = useI18n();
  const unassigned = props.spots.filter((spot) => spot.assignedTo === null).length;
  const number = (value: number) => value.toLocaleString(language === "ar" ? "ar-AE" : "en-AE");
  return (
    <section aria-labelledby="assign-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="assign-heading" className="text-xl font-bold">
          {t("spotsToAssignTitle")}
        </h2>
        {props.spots.length > 0 && (
          <p className="text-sm text-muted">{t("assignCounts", { unassigned: number(unassigned), total: number(props.spots.length) })}</p>
        )}
      </div>
      {props.spots.length === 0 ? (
        <p>{t("spotsToAssignEmpty")}</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {props.spots.map((spot) => (
            <AssignRow key={`${spot.id}:${spot.assignedTo ?? ""}`} spot={spot} team={props.team} token={props.token} now={props.now} onChanged={props.onChanged} />
          ))}
        </ul>
      )}
    </section>
  );
}
