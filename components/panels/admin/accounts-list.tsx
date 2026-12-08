"use client";

import { useId, useState } from "react";
import { ROLE_LABEL_KEYS } from "@/components/auth/role-label";
import type { AccountEntry } from "@/lib/admin/accounts";
import { changeAccount } from "@/lib/admin/client-api";
import { ROLES, type Role } from "@/lib/auth/roles";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { fieldClass, secondaryButton } from "./create-staff-form";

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
  readonly onChanged: () => void;
}) {
  const { t, language } = useI18n();
  const [role, setRole] = useState<Role>(account.role);
  const [isBusy, setIsBusy] = useState(false);
  const [isConfirmingDisable, setIsConfirmingDisable] = useState(false);
  const [feedback, setFeedback] = useState<RowFeedback | null>(null);
  const locale = language === "ar" ? "ar-AE" : "en-AE";
  const headingId = `account-${account.id}`;
  const roleSelectId = useId();

  const apply = async (change: { readonly role?: Role; readonly isDisabled?: boolean }) => {
    if (isBusy) {
      return;
    }
    setIsBusy(true);
    setFeedback(null);
    try {
      await changeAccount(token, account.id, change);
      // A disabled worker could still know the shared invite code (until it is retired).
      setFeedback(change.isDisabled && account.role === "responder" ? { kind: "warn_invite_code" } : { kind: "ok" });
      onChanged();
    } catch (error) {
      setFeedback({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
    } finally {
      setIsBusy(false);
      setIsConfirmingDisable(false);
    }
  };

  const handleDisableClick = () => {
    if (account.isDisabled) {
      void apply({ isDisabled: false });
      return;
    }
    // Two taps instead of a browser dialog: the second tap confirms.
    if (!isConfirmingDisable) {
      setIsConfirmingDisable(true);
      return;
    }
    void apply({ isDisabled: true });
  };

  return (
    <li className="card flex flex-col gap-3 p-3" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <h3 id={headingId} className="break-all font-bold" dir="ltr">
            {account.email ?? "—"} {isSelf ? <span dir="auto">{t("youMarker")}</span> : null}
          </h3>
          {account.nickname && <p className="text-sm">{account.nickname}</p>}
          <p className="text-sm">
            {account.lastSignInAt ? t("lastSignIn", { date: new Date(account.lastSignInAt).toLocaleString(locale) }) : t("neverSignedIn")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full bg-ink/10 px-3 py-1 text-sm font-bold">{t(ROLE_LABEL_KEYS[account.role])}</span>
          <span className={`rounded-full px-3 py-1 text-sm font-bold ${account.isDisabled ? "bg-danger text-white" : "bg-leaf text-white"}`}>
            {account.isDisabled ? t("statusDisabled") : t("statusActive")}
          </span>
        </div>
      </div>
      {!isSelf && (
        <div className="flex flex-wrap items-end gap-2">
          {/* Label beside, not around, the select: a wrapping label folds every option into its name. */}
          <div className="flex flex-col gap-1">
            <label htmlFor={roleSelectId} className="text-sm font-semibold">
              {t("roleLabel")}
            </label>
            <select id={roleSelectId} value={role} onChange={(event) => setRole(event.target.value as Role)} className={fieldClass}>
              {ROLES.map((option) => (
                <option key={option} value={option}>
                  {t(ROLE_LABEL_KEYS[option])}
                </option>
              ))}
            </select>
          </div>
          <button type="button" aria-disabled={isBusy || role === account.role} onClick={() => role !== account.role && void apply({ role })} className={secondaryButton}>
            {t("changeRole")}
          </button>
          <button
            type="button"
            aria-disabled={isBusy}
            onClick={handleDisableClick}
            className={`${secondaryButton} ${isConfirmingDisable ? "border-danger bg-danger text-white" : ""}`}
          >
            {account.isDisabled ? t("enableAccount") : isConfirmingDisable ? t("confirmDisable") : t("disableAccount")}
          </button>
        </div>
      )}
      <p role="status" className="text-sm font-semibold empty:hidden">
        {feedback?.kind === "ok" ? t("accountUpdated") : feedback?.kind === "warn_invite_code" ? t("inviteCodeWarning") : null}
      </p>
      <p role="alert" className="text-sm font-semibold text-danger empty:hidden">
        {feedback?.kind === "error" ? t(feedback.message) : null}
      </p>
    </li>
  );
}

/** Named accounts with role and enable/disable controls. You cannot change your own account. */
export function AccountsList({
  accounts,
  selfEmail,
  token,
  onChanged,
}: {
  readonly accounts: readonly AccountEntry[];
  readonly selfEmail: string | null;
  readonly token: string;
  readonly onChanged: () => void;
}) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="accounts-heading" className="flex flex-col gap-3">
      <h2 id="accounts-heading" className="text-xl font-bold">
        {t("accountsTitle")}
      </h2>
      {accounts.length === 0 ? (
        <p>{t("accountsEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {accounts.map((account) => (
            // Key includes the server state so a row resets its local selection after a change.
            <AccountRow
              key={`${account.id}-${account.role}-${account.isDisabled}`}
              account={account}
              isSelf={selfEmail !== null && account.email === selfEmail}
              token={token}
              onChanged={onChanged}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
