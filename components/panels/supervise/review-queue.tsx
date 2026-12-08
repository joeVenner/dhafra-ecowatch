"use client";

import { useId, useState } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { reviewSpot } from "@/lib/supervise/client-api";
import { actionsFor, type ReviewAction, type ReviewItem, type ReviewReason } from "@/lib/supervise/supervise";
import { secondaryButton } from "../styles";
import { SpotSummary } from "./spot-summary";
import { useRowAction } from "./use-action";

const REASON_KEYS: Readonly<Record<ReviewReason, MessageKey>> = {
  ai_unsure: "reasonAiUnsure",
  doubtful_cleanup: "reasonDoubtfulCleanup",
  hidden: "reasonHidden",
};

const ACTION_KEYS: Readonly<Record<ReviewAction, MessageKey>> = {
  approve: "actionApprove",
  flag: "actionFlag",
  unflag: "actionUnflag",
  reopen: "actionReopen",
};

/** Actions that hide a spot or undo a clean-up take a second tap (no browser dialogs). */
const CONFIRM_KEYS: Partial<Readonly<Record<ReviewAction, MessageKey>>> = {
  flag: "actionConfirmFlag",
  reopen: "actionConfirmReopen",
};

function ReviewCard({ item, token, now, onChanged }: { readonly item: ReviewItem; readonly token: string; readonly now: Date; readonly onChanged: () => void }) {
  const { t } = useI18n();
  const headingId = useId();
  const [armed, setArmed] = useState<ReviewAction | null>(null);
  const { isBusy, feedback, run } = useRowAction(onChanged);

  const handle = (action: ReviewAction) => {
    if (CONFIRM_KEYS[action] && armed !== action) {
      setArmed(action);
      return;
    }
    setArmed(null);
    void run(() => reviewSpot(token, item.id, action));
  };

  const armedKey = armed ? CONFIRM_KEYS[armed] : undefined;

  return (
    <li aria-labelledby={headingId} data-spot-id={item.id} className="card flex flex-col gap-3 p-3">
      <p className="w-fit rounded-full bg-warn px-3 py-0.5 text-sm font-bold text-ink">{t(REASON_KEYS[item.reason])}</p>
      <div className="flex gap-2">
        {item.photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
          <img src={item.photoUrl} alt={t("beforePhotoAlt")} className="h-28 w-28 shrink-0 rounded-xl object-cover" loading="lazy" />
        )}
        {item.afterPhotoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
          <img src={item.afterPhotoUrl} alt={t("afterPhotoAlt")} className="h-28 w-28 shrink-0 rounded-xl object-cover" loading="lazy" />
        )}
      </div>
      <SpotSummary spot={item} headingId={headingId} now={now} />
      <div className="flex flex-wrap gap-2">
        {actionsFor(item.reason, item.status).map((action) => (
          <button
            key={action}
            type="button"
            aria-disabled={isBusy}
            onClick={() => handle(action)}
            onBlur={() => setArmed((current) => (current === action ? null : current))}
            className={`${secondaryButton} ${armed === action ? "border-danger bg-danger text-white" : ""}`}
          >
            {armed === action && armedKey ? t(armedKey) : t(ACTION_KEYS[action])}
          </button>
        ))}
      </div>
      <p role="status" className="min-h-5 text-sm font-semibold">
        {armedKey ? t(armedKey) : feedback?.kind === "ok" ? t("reviewDone") : null}
      </p>
      <p role="alert" className="min-h-5 text-sm font-semibold text-danger">
        {feedback?.kind === "error" ? t(feedback.message) : null}
      </p>
    </li>
  );
}

/** Spots the AI was unsure about, doubtful clean-ups and hidden spots, newest first. */
export function ReviewQueue({ items, token, now, onChanged }: { readonly items: readonly ReviewItem[]; readonly token: string; readonly now: Date; readonly onChanged: () => void }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="review-heading" className="flex flex-col gap-3">
      <h2 id="review-heading" className="text-xl font-bold">
        {t("reviewTitle")}
      </h2>
      {items.length === 0 ? (
        <p>{t("reviewEmpty")}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <ReviewCard key={item.id} item={item} token={token} now={now} onChanged={onChanged} />
          ))}
        </ul>
      )}
    </section>
  );
}
