"use client";

import { useId, useRef, useState } from "react";
import { Icon } from "@/components/nav/icons";
import { ReportApiError } from "@/lib/report/client-api";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { assignSpot, suggestAssignee } from "@/lib/supervise/client-api";
import { workersByLoad, workerState, type AssignHintResponse } from "@/lib/supervise/workload";
import type { MessageKey } from "@/lib/i18n/messages";
import type { AssignableSpot, TeamMember } from "@/lib/supervise/supervise";
import { fieldClass, primaryButton, secondaryButton } from "../styles";
import { SpotSummary } from "./spot-summary";
import { useMemberName } from "./team-list";
import { useRowAction } from "./use-action";

const NONE = "";

type HintState =
  | { readonly kind: "idle" }
  | { readonly kind: "asking" }
  | { readonly kind: "done"; readonly response: AssignHintResponse; readonly loadedAt: number }
  | { readonly kind: "error"; readonly message: MessageKey };

const HINT_FALLBACK: Readonly<Record<Exclude<AssignHintResponse["status"], "ready">, MessageKey>> = {
  no_workers: "assignHintNoWorkers",
  budget: "assignHintBudget",
  user_limit: "assignHintLimit",
  unavailable: "assignHintUnavailable",
};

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
  const { t, language } = useI18n();
  const nameOf = useMemberName();
  const headingId = useId();
  const selectId = useId();
  const hintId = useId();
  const [rawHint, setHint] = useState<HintState>({ kind: "idle" });
  // A suggestion was made against the loads on screen; once the list reloads it is out of date.
  const hint: HintState = rawHint.kind === "done" && rawHint.loadedAt !== now.getTime() ? { kind: "idle" } : rawHint;
  const isAsking = useRef(false);
  const workers = workersByLoad(team);
  const optionLabel = (member: TeamMember): string => {
    const state = workerState(member);
    const name = nameOf(member);
    return state === "busy" ? t("assignOptionBusy", { name }) : state === "queued" ? t("assignOptionQueued", { name, count: member.assignedOpen }) : t("assignOptionFree", { name });
  };
  const suggested = hint.kind === "done" && hint.response.hint ? team.find((member) => member.id === hint.response.hint?.workerId) ?? null : null;

  const askForHint = async () => {
    if (isAsking.current) {
      return;
    }
    isAsking.current = true;
    setHint({ kind: "asking" });
    try {
      setHint({ kind: "done", response: await suggestAssignee(token, spot.id), loadedAt: now.getTime() });
    } catch (error) {
      setHint({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
    } finally {
      isAsking.current = false;
    }
  };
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
            {/* Least busy first, each with what they are doing now. */}
            {workers.map((member) => (
              <option key={member.id} value={member.id}>
                {optionLabel(member)}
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
      {workers.length > 0 && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            aria-disabled={hint.kind === "asking"}
            aria-describedby={hint.kind === "idle" ? undefined : hintId}
            onClick={() => void askForHint()}
            className="btn btn-quiet btn-sm w-fit text-dune"
          >
            <Icon name="sparkle" className="h-4 w-4" />
            {hint.kind === "asking" ? t("assignSuggesting") : t("assignSuggest")}
          </button>
          <div id={hintId} role="status" className={hint.kind === "idle" || hint.kind === "asking" ? "sr-only" : ""}>
            {hint.kind === "asking" && <p>{t("assignSuggesting")}</p>}
            {suggested && hint.kind === "done" && hint.response.hint ? (
              <div className="flex flex-col gap-2 rounded-xl bg-sand-deep/60 p-3 ring-1 ring-line">
                <p className="flex items-center gap-1.5 text-sm font-bold">
                  <Icon name="sparkle" className="h-4 w-4 text-dune" />
                  <span>
                    {t("assignHintTitle", { name: nameOf(suggested) })}
                  </span>
                </p>
                <p className="text-sm">{hint.response.hint.reason[language]}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft(suggested.id)}
                    aria-disabled={selected === suggested.id}
                    className="btn btn-secondary btn-sm"
                  >
                    {t("assignHintUse")}
                  </button>
                  <span className="text-xs text-muted">{t("assignHintNote")}</span>
                </div>
              </div>
            ) : hint.kind === "done" ? (
              <p className="text-sm text-muted">{t(hint.response.status === "ready" ? "assignHintUnavailable" : HINT_FALLBACK[hint.response.status])}</p>
            ) : hint.kind === "error" ? (
              <p className="text-sm font-semibold text-danger">{t(hint.message)}</p>
            ) : null}
          </div>
        </div>
      )}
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
        <ul className="grid items-start gap-3 lg:grid-cols-2">
          {props.spots.map((spot) => (
            <AssignRow key={`${spot.id}:${spot.assignedTo ?? ""}`} spot={spot} team={props.team} token={props.token} now={props.now} onChanged={props.onChanged} />
          ))}
        </ul>
      )}
    </section>
  );
}
