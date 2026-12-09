"use client";

import type { ReactNode, Ref } from "react";
import type { MessageKey } from "@/lib/i18n/messages";
import { useI18n } from "@/lib/i18n/i18n-provider";

/**
 * Title of a console page plus its two live regions (status, alert). They are always in the
 * page, so changes are announced even when the row that caused them disappears.
 */
export function PageHeading({
  title,
  lead,
  status,
  error,
  headingRef,
}: {
  readonly title: string;
  readonly lead?: ReactNode;
  readonly status: MessageKey | null;
  readonly error: MessageKey | null;
  readonly headingRef?: Ref<HTMLHeadingElement>;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-1">
      <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-extrabold outline-none">
        {title}
      </h1>
      {lead && <p className="max-w-prose text-base text-ink/75">{lead}</p>}
      <p role="status" className="font-semibold">
        {status ? t(status) : null}
      </p>
      <p role="alert" className="font-semibold text-danger">
        {error ? t(error) : null}
      </p>
    </div>
  );
}
