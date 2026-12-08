"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PhotoWithBoxes } from "@/components/report/photo-with-boxes";
import { captureBlurredPhoto } from "@/lib/camera/capture-blurred-photo";
import { useCamera } from "@/lib/camera/use-camera";
import { useLocation, type LocationFix } from "@/lib/camera/use-location";
import { MAX_BAGS_FILLED, MAX_KG_REMOVED, parseOptionalAmount } from "@/lib/cleanups/amounts";
import { decideCleanup, getPendingCleanup, submitCleanup, type CleanupSubmitResult, type DecisionResult } from "@/lib/cleanups/client-api";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { preloadFaceDetector, PrivacyError } from "@/lib/privacy/face-blur";
import { ReportApiError } from "@/lib/report/client-api";
import { getWorklist } from "@/lib/responders/client-api";
import type { WorklistEntry } from "@/lib/responders/worklist";
import type { CleanupVerdict, HumanDecision } from "@/lib/rules/types";
import { getAccessToken } from "@/lib/supabase/browser";

const MAX_GPS_ACCURACY_M = 100;

type Step =
  | { readonly kind: "loading" }
  | { readonly kind: "camera"; readonly spot: WorklistEntry }
  | { readonly kind: "working"; readonly message: MessageKey; readonly spot: WorklistEntry }
  | { readonly kind: "review"; readonly photoUrl: string; readonly submitted: CleanupSubmitResult; readonly error: MessageKey | null }
  | { readonly kind: "done"; readonly result: DecisionResult }
  | { readonly kind: "error"; readonly message: MessageKey; readonly canRetry: boolean; readonly spot?: WorklistEntry };

const VERDICT_TEXT: Readonly<Record<CleanupVerdict, MessageKey>> = {
  cleaned: "verdictCleaned",
  partial: "verdictPartial",
  not_cleaned: "verdictNotCleaned",
};
const VERDICT_MARK: Readonly<Record<CleanupVerdict, string>> = { cleaned: "✓", partial: "◐", not_cleaned: "✗" };

const primaryButton =
  "min-h-14 w-full rounded-2xl bg-ink px-6 text-xl font-bold text-sand disabled:opacity-40 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";
const secondaryButton =
  "min-h-14 w-full rounded-2xl border-2 border-ink px-6 text-lg font-semibold text-ink disabled:opacity-40 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";
const field =
  "min-h-12 w-full rounded-xl border-2 border-ink bg-white px-4 text-lg focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";

function toMessage(error: unknown): MessageKey {
  return error instanceof ReportApiError ? error.messageKey : "errorGeneric";
}

/** Retake problems send the responder straight back to the camera, keeping their inputs. */
const RETAKE_MESSAGES: ReadonlySet<MessageKey> = new Set<MessageKey>(["errorTooFar", "errorNotSamePlace", "errorTooOld", "errorGps", "errorBlurry", "errorRetake", "errorScreen"]);

function revokeIfObjectUrl(url: string | null): void {
  if (url?.startsWith("blob:")) {
    URL.revokeObjectURL(url);
  }
}

/** US-6: after photo → AI before/after check → responder confirms or disagrees. */
export function CleanupFlow({ spotId }: { readonly spotId: string }) {
  const { t, language } = useI18n();
  const [step, setStep] = useState<Step>({ kind: "loading" });
  const { videoRef, status: cameraStatus } = useCamera(step.kind === "camera");
  const location = useLocation();
  const [kg, setKg] = useState("");
  const [bags, setBags] = useState("");
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDisagreeing, setIsDisagreeing] = useState(false);
  const [isNoteMissing, setIsNoteMissing] = useState(false);
  const isBusyRef = useRef(false);
  const photoUrlRef = useRef<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  const loadSpot = useCallback(async () => {
    try {
      const { spots } = await getWorklist(await getAccessToken());
      const spot = spots.find((item) => item.id === spotId);
      if (spot?.isClaimedByMe && spot.status === "pending_review") {
        // The after photo is already in: resume the decision instead of leaving the spot stuck.
        const pending = await getPendingCleanup(await getAccessToken(), spotId);
        revokeIfObjectUrl(photoUrlRef.current);
        photoUrlRef.current = pending.photoUrl;
        setStep({ kind: "review", photoUrl: pending.photoUrl, submitted: pending, error: null });
        return;
      }
      if (!spot || !spot.isClaimedByMe || spot.status !== "claimed") {
        setStep({ kind: "error", message: "spotNotClaimed", canRetry: false });
        return;
      }
      setStep({ kind: "camera", spot });
    } catch (error) {
      setStep({ kind: "error", message: toMessage(error), canRetry: true });
    }
  }, [spotId]);

  useEffect(() => {
    void preloadFaceDetector().catch(() => undefined);
    const timer = window.setTimeout(() => void loadSpot(), 0);
    return () => {
      window.clearTimeout(timer);
      revokeIfObjectUrl(photoUrlRef.current);
    };
  }, [loadSpot]);

  useEffect(() => {
    if (step.kind !== "loading" && step.kind !== "working") {
      headingRef.current?.focus();
    }
  }, [step.kind]);

  const fix: LocationFix | null = location.status === "fix" ? location.fix : null;
  const isFixGood = fix !== null && fix.accuracyM <= MAX_GPS_ACCURACY_M;
  const kgParsed = parseOptionalAmount(kg, MAX_KG_REMOVED, false);
  const bagsParsed = parseOptionalAmount(bags, MAX_BAGS_FILLED, true);

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !fix || isBusyRef.current || step.kind !== "camera" || !kgParsed.ok || !bagsParsed.ok) {
      return;
    }
    isBusyRef.current = true;
    const { spot } = step;
    const capturedAt = new Date();
    const at = fix;
    try {
      const photo = await captureBlurredPhoto(video, () => setStep({ kind: "working", message: "protectingPrivacy", spot }));
      setStep({ kind: "working", message: "checkingCleanup", spot });
      const submitted = await submitCleanup(await getAccessToken(), spotId, photo, {
        lat: at.lat,
        lng: at.lng,
        accuracyM: at.accuracyM,
        capturedAt,
        kgRemoved: kgParsed.value,
        bagsFilled: bagsParsed.value,
      });
      revokeIfObjectUrl(photoUrlRef.current);
      const photoUrl = URL.createObjectURL(photo);
      photoUrlRef.current = photoUrl;
      setStep({ kind: "review", photoUrl, submitted, error: null });
    } catch (error) {
      if (error instanceof PrivacyError) {
        console.error("[cleanup] privacy step failed; nothing uploaded", error);
        setStep({ kind: "error", message: "privacyFailed", canRetry: true, spot });
      } else {
        if (!(error instanceof ReportApiError)) {
          console.error("[cleanup] capture failed", error);
        }
        setStep({ kind: "error", message: toMessage(error), canRetry: true, spot });
      }
    } finally {
      isBusyRef.current = false;
    }
  };

  const decide = async (decision: HumanDecision) => {
    if (step.kind !== "review" || isBusyRef.current) {
      return;
    }
    if (decision === "disagreed" && note.trim() === "") {
      setIsNoteMissing(true);
      return;
    }
    isBusyRef.current = true;
    setIsSaving(true);
    try {
      const result = await decideCleanup(await getAccessToken(), step.submitted.cleanupId, decision, decision === "disagreed" ? note : "");
      setStep({ kind: "done", result });
    } catch (error) {
      if (error instanceof ReportApiError && error.status === 409) {
        // Already decided (perhaps the answer was lost in transit): reload the real state.
        setStep({ kind: "loading" });
        void loadSpot();
        return;
      }
      // The after photo is stored; staying here lets the responder simply retry the decision.
      setStep({ ...step, error: toMessage(error) });
    } finally {
      isBusyRef.current = false;
      setIsSaving(false);
    }
  };

  const backLink = (
    <Link href="/console/work" className={`${secondaryButton} flex items-center justify-center`}>
      {t("backToWorklist")}
    </Link>
  );

  return (
    <div className="flex flex-col gap-4">
      {step.kind === "loading" && <p role="status">{t("loading")}</p>}

      {step.kind === "camera" && (
        <section aria-labelledby="after-heading" className="flex flex-col gap-4">
          <h1 id="after-heading" ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold outline-none">
            {t("afterPhotoTitle")}
          </h1>
          <p className="text-base">{t("afterPhotoHint")}</p>
          {step.spot.photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
            <img src={step.spot.photoUrl} alt={t("beforePhotoAlt")} className="h-32 w-auto self-start rounded-xl border-2 border-ink object-cover" />
          )}
          <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border-2 border-ink bg-black">
            <video ref={videoRef} playsInline muted autoPlay aria-hidden="true" className="h-full w-full object-cover" />
            {cameraStatus !== "ready" && (
              <p role="status" className="absolute inset-0 flex items-center justify-center p-6 text-center text-lg font-semibold text-white">
                {cameraStatus === "starting" ? t("cameraStarting") : cameraStatus === "denied" ? t("cameraDenied") : t("cameraUnavailable")}
              </p>
            )}
          </div>
          <p role="status" aria-live="polite" className="text-base font-semibold">
            {location.status === "waiting" && t("locationWaiting")}
            {(location.status === "denied" || location.status === "unavailable") && t("locationDenied")}
            {fix && !isFixGood && t("locationPoor", { accuracy: Math.round(fix.accuracyM) })}
            {fix && isFixGood && t("locationReady", { accuracy: Math.round(fix.accuracyM) })}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-sm font-semibold">
              {t("kgRemoved")}
              <input
                value={kg}
                onChange={(event) => setKg(event.target.value)}
                inputMode="decimal"
                aria-invalid={!kgParsed.ok}
                aria-describedby={kgParsed.ok ? undefined : "kg-error"}
                className={field}
              />
              {!kgParsed.ok && (
                <span id="kg-error" className="font-semibold text-danger">
                  {t("amountInvalid")}
                </span>
              )}
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              {t("bagsFilled")}
              <input
                value={bags}
                onChange={(event) => setBags(event.target.value)}
                inputMode="numeric"
                aria-invalid={!bagsParsed.ok}
                aria-describedby={bagsParsed.ok ? undefined : "bags-error"}
                className={field}
              />
              {!bagsParsed.ok && (
                <span id="bags-error" className="font-semibold text-danger">
                  {t("amountInvalid")}
                </span>
              )}
            </label>
          </div>
          <button type="button" onClick={() => void capture()} disabled={cameraStatus !== "ready" || !isFixGood || !kgParsed.ok || !bagsParsed.ok} className={primaryButton}>
            <span aria-hidden="true">📷 </span>
            {t("capture")}
          </button>
        </section>
      )}

      {step.kind === "working" && (
        <div role="status" aria-live="polite" className="flex min-h-64 flex-col items-center justify-center gap-4 text-center">
          <div aria-hidden="true" className="h-12 w-12 animate-spin rounded-full border-4 border-ink border-t-transparent" />
          <p className="text-xl font-semibold">{t(step.message)}</p>
        </div>
      )}

      {step.kind === "review" && (
        <section aria-labelledby="verdict-heading" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <h1 id="verdict-heading" ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold outline-none">
              <span aria-hidden="true">{VERDICT_MARK[step.submitted.analysis.verdict]} </span>
              {t(VERDICT_TEXT[step.submitted.analysis.verdict])}
            </h1>
            <span className="rounded-full bg-warn px-3 py-1 text-sm font-bold text-ink">{t("aiSuggestion")}</span>
          </div>
          {step.submitted.isDemo && <p className="rounded-lg bg-ink/10 p-2 text-sm font-semibold">{t("demoBadge")}</p>}
          <PhotoWithBoxes src={step.photoUrl} boxes={step.submitted.analysis.remaining} alt={t("afterPhotoAlt")} />
          <p className="text-lg">{language === "ar" ? step.submitted.analysis.reason_ar : step.submitted.analysis.reason_en}</p>
          {step.error && (
            <p role="alert" className="rounded-lg border-2 border-danger p-3 font-semibold text-danger">
              {t(step.error)}
            </p>
          )}
          {!isDisagreeing && (
            <>
              <button type="button" onClick={() => void decide("confirmed")} disabled={isSaving} aria-busy={isSaving} className={primaryButton}>
                {step.submitted.analysis.verdict === "cleaned" ? t("agree") : t("confirmReopens")}
              </button>
              <button type="button" onClick={() => setIsDisagreeing(true)} disabled={isSaving} className={secondaryButton}>
                {t("disagree")}
              </button>
            </>
          )}
          {isDisagreeing && (
            <>
              <label className="flex flex-col gap-1 text-base font-semibold">
                {t("disagreeNote")}
                <textarea
                  value={note}
                  onChange={(event) => {
                    setNote(event.target.value);
                    setIsNoteMissing(false);
                  }}
                  maxLength={500}
                  rows={3}
                  required
                  autoFocus
                  aria-invalid={isNoteMissing}
                  aria-describedby={isNoteMissing ? "note-error" : undefined}
                  className={`${field} py-2`}
                />
              </label>
              {isNoteMissing && (
                <p id="note-error" role="alert" className="font-semibold text-danger">
                  {t("noteRequired")}
                </p>
              )}
              <button type="button" onClick={() => void decide("disagreed")} disabled={isSaving} aria-busy={isSaving} className={primaryButton}>
                {t("sendDisagreement")}
              </button>
              <button type="button" onClick={() => setIsDisagreeing(false)} disabled={isSaving} className={secondaryButton}>
                {t("agree")}
              </button>
            </>
          )}
          {step.error && backLink}
        </section>
      )}

      {step.kind === "done" && (
        <section aria-labelledby="cleanup-done-heading" className="flex flex-col gap-4 text-center">
          <h1 id="cleanup-done-heading" ref={headingRef} tabIndex={-1} className="text-3xl font-extrabold outline-none">
            {step.result.isVerifiedClean ? t("cleanupClosed") : t("cleanupReopened")}
          </h1>
          {step.result.pointsAwarded > 0 && <p className="text-2xl font-extrabold">{t("pointsEarned", { points: step.result.pointsAwarded })}</p>}
          {backLink}
        </section>
      )}

      {step.kind === "error" && (
        <section role="alert" aria-labelledby="cleanup-error-heading" className="flex flex-col gap-4 text-center">
          <h1 id="cleanup-error-heading" ref={headingRef} tabIndex={-1} className="text-xl font-semibold outline-none">
            {t(step.message)}
          </h1>
          {step.canRetry && (
            <button
              type="button"
              onClick={() => {
                if (step.spot) {
                  setStep({ kind: "camera", spot: step.spot });
                } else {
                  setStep({ kind: "loading" });
                  void loadSpot();
                }
              }}
              className={primaryButton}
            >
              {step.spot && RETAKE_MESSAGES.has(step.message) ? t("retakePhoto") : t("retry")}
            </button>
          )}
          {backLink}
        </section>
      )}
    </div>
  );
}
