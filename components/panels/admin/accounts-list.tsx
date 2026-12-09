"use client";

import { useId, useRef, useState } from "react";
import { ROLE_LABEL_KEYS } from "@/components/auth/role-label";
import type { AccountEntry } from "@/lib/admin/accounts";
import { changeAccount } from "@/lib/admin/client-api";
import { isRole, ROLES, type Role } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { fieldClass, primaryButton, secondaryButton } from "../styles";

type RowFeedback = { readonly kind: "ok" } | { readonly kind: "error"; readonly message: MessageKey } | { readonly kind: "warn_invite_code" };

function AccountRow({
  account,
  isSelf,
  token,
  onChanged,
}: {
  readonly account: AccountEntry;
  readonly isSelf: boolean;
  readonly token: string;
  readonly onChanged: (id: string) => void;
}) {
  const { t, language } = useI18n();
  // The chosen role is a draft over the server value; it clears once the change is saved.
  const [draftRole, setDraftRole] = useState<Role | null>(null);
  const role = draftRole ?? account.role;
  const [isBusy, setIsBusy] = useState(false);
  const isSubmitting = useRef(false);
  const [isConfirmingDisable, setIsConfirmingDisable] = useState(false);
  const [feedback, setFeedback] = useState<RowFeedback | null>(null);
  const locale = language === "ar" ? "ar-AE" : "en-AE";
  const headingId = useId();
  const roleSelectId = useId();

  const apply = async (change: { readonly role?: Role; readonly isDisabled?: boolean }) => {
    if (isSubmitting.current) {
      return;
    }
    isSubmitting.current = true;
    setIsBusy(true);
    setFeedback(null);
    try {
      await changeAccount(token, account.id, change);
      setDraftRole(null);
      // A disabled worker could still know the shared invite code (until it is retired).
      setFeedback(change.isDisabled && account.role === "responder" ? { kind: "warn_invite_code" } : { kind: "ok" });
      onChanged(account.id);
    } catch (error) {
      setFeedback({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
    } finally {
      isSubmitting.current = false;
      setIsBusy(false);
      setIsConfirmingDisable(false);
    }
  };

  const handleDisableClick = () => {
    if (account.isDisabled) {
      void apply({ isDisabled: false });
      return;
    }
    // Two taps instead of a browser dialog: the second tap confirms. Leaving the button disarms it.
    if (!isConfirmingDisable) {
      setIsConfirmingDisable(true);
      return;
    }
    void apply({ isDisabled: true });
  };

  const statusText = isConfirmingDisable
    ? t("confirmDisable")
    : feedback?.kind === "ok"
      ? t("accountUpdated")
      : feedback?.kind === "warn_invite_code"
        ? t("inviteCodeWarning")
        : null;
  const errorText = feedback?.kind === "error" ? t(feedback.message) : null;
  const initial = (account.nickname ?? account.email ?? "?").trim().charAt(0).toUpperCase() || "?";

  return (
    <li className={`flex flex-col gap-3 px-4 py-3 lg:flex-row lg:flex-wrap lg:items-center ${account.isDisabled ? "bg-sand-deep/40" : ""}`} aria-labelledby={headingId}>
      <div className="flex min-w-0 items-start gap-3 lg:flex-1 lg:items-center">
        <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-base font-extrabold ${account.isDisabled ? "bg-line text-muted" : "bg-ink text-sand"}`}>
          {initial}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 id={headingId} className="font-bold">
            <bdi dir="ltr" className="break-all">
              {account.email ?? "—"}
            </bdi>{" "}
            {isSelf ? t("youMarker") : null}
          </h3>
          <p className="text-sm text-muted">
            {account.nickname && (
              <>
                <bdi>{account.nickname}</bdi> ·{" "}
              </>
            )}
            {account.lastSignInAt
              ? t("lastSignIn", { date: new Date(account.lastSignInAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dubai" }) })
              : t("neverSignedIn")}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1.5 lg:w-52">
          <span className="chip bg-ink/[0.08] text-ink">{t(ROLE_LABEL_KEYS[account.role])}</span>
          {/* Status is written out, never shown by colour alone. */}
          <span className={`chip ${account.isDisabled ? "bg-danger text-white" : "bg-leaf text-white"}`}>
            {account.isDisabled ? t("statusDisabled") : t("statusActive")}
          </span>
        </div>
      </div>
      {!isSelf && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 lg:border-0 lg:pt-0">
          {/* Label beside, not around, the select: a wrapping label folds every option into its name. */}
          <label htmlFor={roleSelectId} className="text-sm font-semibold">
            {t("roleLabel")}
          </label>
          <select
            id={roleSelectId}
            value={role}
            onChange={(event) => setDraftRole(isRole(event.target.value) ? event.target.value : null)}
            className={`${fieldClass} w-auto`}
          >
            {ROLES.map((option) => (
              <option key={option} value={option}>
                {t(ROLE_LABEL_KEYS[option])}
              </option>
            ))}
          </select>
          {/* Shown only once a different role is picked, so rows stay short. */}
          {role !== account.role && (
            <button type="button" aria-disabled={isBusy} onClick={() => void apply({ role })} className={primaryButton}>
              {t("changeRole")}
            </button>
          )}
          <button
            type="button"
            aria-disabled={isBusy}
            onClick={handleDisableClick}
            onBlur={() => setIsConfirmingDisable(false)}
            className={`${secondaryButton} ms-auto ${isConfirmingDisable ? "border-danger bg-danger text-white" : ""}`}
          >
            {account.isDisabled ? t("enableAccount") : isConfirmingDisable ? t("confirmDisable") : t("disableAccount")}
          </button>
        </div>
      )}
      {/* Live regions stay in the page (never display:none) so screen readers announce changes;
          they take no space while empty. */}
      <p role="status" className={statusText ? "text-sm font-semibold lg:basis-full" : "sr-only"}>
        {statusText}
      </p>
      <p role="alert" className={errorText ? "text-sm font-semibold text-danger lg:basis-full" : "sr-only"}>
        {errorText}
      </p>
    </li>
  );
}

/** Named accounts (already sorted and filtered) with role and enable/disable controls. You cannot change your own account. */
export function AccountsList({
  accounts,
  selfEmail,
  token,
  onChanged,
  countText,
  emptyText,
}: {
  readonly accounts: readonly AccountEntry[];
  readonly selfEmail: string | null;
  readonly token: string;
  readonly onChanged: (id: string) => void;
  readonly countText: string;
  readonly emptyText: string;
}) {
  const { t } = useI18n();
  const self = selfEmail?.toLowerCase() ?? null;
  return (
    <section aria-labelledby="accounts-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="accounts-heading" className="text-lg font-bold">
          {t("accountsTitle")}
        </h2>
        {/* Announced politely as the search or filter narrows the list. */}
        <p role="status" aria-atomic="true" className="text-sm text-muted">
          {countText}
        </p>
      </div>
      {accounts.length === 0 ? (
        <p className="rounded-xl bg-paper p-4 text-sm ring-1 ring-line">{emptyText}</p>
      ) : (
        <ul className="card flex flex-col divide-y divide-line overflow-hidden p-0">
          {accounts.map((account) => (
            // Keyed by id only: a row keeps its feedback and focus across a refresh.
            <AccountRow key={account.id} account={account} isSelf={self !== null && account.email?.toLowerCase() === self} token={token} onChanged={onChanged} />
          ))}
        </ul>
      )}
    </section>
  );
}
