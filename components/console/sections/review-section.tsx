"use client";

import { useCallback, useRef } from "react";
import { ReviewQueue } from "@/components/panels/supervise/review-queue";
import type { MessageKey } from "@/lib/i18n/messages";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { PageHeading } from "../page-heading";
import { useSupervise } from "./use-supervise";

/** Worker admin: AI-unsure reports, doubtful clean-ups and hidden spots, each with its actions. */
export function ReviewSection() {
  const { t } = useI18n();
  const { data, loadedAt, error, isLoading, token, announcement, handleChanged } = useSupervise();
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const handleReviewed = useCallback(
    (message: MessageKey | null) => {
      handleChanged(message);
      reviewHeading.current?.focus();
    },
    [handleChanged],
  );
  return (
    <>
      <PageHeading title={t("consoleReview")} lead={t("consoleReviewLead")} status={isLoading ? "loading" : announcement} error={error} />
      {data && <ReviewQueue items={data.review} token={token} now={loadedAt} onChanged={handleReviewed} headingRef={reviewHeading} />}
    </>
  );
}
