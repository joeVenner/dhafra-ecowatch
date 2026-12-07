"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { captureFrame, useCamera } from "@/lib/camera/use-camera";
import { useLocation, type LocationFix } from "@/lib/camera/use-location";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { LEVEL_LABELS, type MessageKey } from "@/lib/i18n/messages";
import { fitWithin } from "@/lib/privacy/face-geometry";
import { blurFacesInPlace, preloadFaceDetector, PrivacyError } from "@/lib/privacy/face-blur";
import { confirmReport, ReportApiError, submitReport, type ConfirmResult, type SubmitResult } from "@/lib/report/client-api";
import { getAccessToken } from "@/lib/supabase/browser";
import { HazardAlert } from "./hazard-alert";
import { LabelEditor, type EditableLabels } from "./label-editor";
import { PhotoWithBoxes } from "./photo-with-boxes";

/** Mirrors the server default (MAX_GPS_ACCURACY_M); the server stays the authority. */
const MAX_GPS_ACCURACY_M = 100;
const MAX_PHOTO_SIDE = 1024;
const JPEG_QUALITY = 0.8;

type Step =
  | { readonly kind: "camera" }
  | { readonly kind: "working"; readonly message: MessageKey }
  | { readonly kind: "review"; readonly photoUrl: string; readonly submitted: SubmitResult }
  | { readonly kind: "saving"; readonly photoUrl: string; readonly submitted: SubmitResult }
  | { readonly kind: "done"; readonly result: ConfirmResult; readonly durationMs: number }
  | { readonly kind: "error"; readonly message: MessageKey };

const primaryButton =
  "min-h-14 w-full rounded-2xl bg-ink px-6 text-xl font-bold text-sand disabled:opacity-40 focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";
const secondaryButton =
  "min-h-14 w-full rounded-2xl border-2 border-ink px-6 text-lg font-semibold text-ink focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus";

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  const size = fitWithin(canvas.width, canvas.height, MAX_PHOTO_SIDE);
  const output = document.createElement("canvas");
  output.width = size.width;
  output.height = size.height;
  const context = output.getContext("2d");
  if (!context) {
    return Promise.reject(new Error("Canvas 2D context unavailable"));
  }
  context.drawImage(canvas, 0, 0, size.width, size.height);
  return new Promise((resolve, reject) =>
    output.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("JPEG encoding failed"))), "image/jpeg", JPEG_QUALITY),
  );
}

function sameLabels(a: EditableLabels, b: EditableLabels): boolean {
  return (
    a.wastePresent === b.wastePresent &&
    a.amount === b.amount &&
    a.wasteTypes.length === b.wasteTypes.length &&
    a.wasteTypes.every((type) => b.wasteTypes.includes(type))
  );
}

export function ReportFlow() {
  const { t, language } = useI18n();
  const { videoRef, status: cameraStatus } = useCamera();
  const location = useLocation();
  const [step, setStep] = useState<Step>({ kind: "camera" });
  const [labels, setLabels] = useState<EditableLabels | null>(null);
  const [useForTraining, setUseForTraining] = useState(false);
  const [showHazard, setShowHazard] = useState(false);
  // US-1 acceptance: time from opening the report screen to submitting.
  const openedAt = useRef(0);
  const photoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    openedAt.current = performance.now();
    void preloadFaceDetector().catch(() => undefined); // the capture step reports failures
    return () => {
      if (photoUrlRef.current) {
        URL.revokeObjectURL(photoUrlRef.current);
      }
    };
  }, []);

  const fix: LocationFix | null = location.status === "fix" ? location.fix : null;
  const isFixGood = fix !== null && fix.accuracyM <= MAX_GPS_ACCURACY_M;
  const canCapture = cameraStatus === "ready" && isFixGood;

  const capture = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !fix) {
      return;
    }
    const capturedAt = new Date();
    const at = fix;
    try {
      const frame = captureFrame(video);
      setStep({ kind: "working", message: "protectingPrivacy" });
      await blurFacesInPlace(frame);
      const photo = await toJpeg(frame);
      setStep({ kind: "working", message: "analysing" });
      const token = await getAccessToken();
      const submitted = await submitReport(token, photo, {
        lat: at.lat,
        lng: at.lng,
        accuracyM: at.accuracyM,
        capturedAt,
        uiLanguage: language,
      });
      if (photoUrlRef.current) {
        URL.revokeObjectURL(photoUrlRef.current);
      }
      const photoUrl = URL.createObjectURL(photo);
      photoUrlRef.current = photoUrl;
      setLabels({
        wastePresent: submitted.analysis.waste_present,
        wasteTypes: submitted.analysis.waste_types,
        amount: submitted.analysis.amount,
      });
      setShowHazard(submitted.analysis.waste_types.includes("hazardous"));
      setStep({ kind: "review", photoUrl, submitted });
    } catch (error) {
      if (error instanceof PrivacyError) {
        console.error("[report] privacy step failed; nothing uploaded", error);
        setStep({ kind: "error", message: "privacyFailed" });
      } else if (error instanceof ReportApiError) {
        setStep({ kind: "error", message: error.messageKey });
      } else {
        console.error("[report] capture failed", error);
        setStep({ kind: "error", message: "errorGeneric" });
      }
    }
  }, [fix, language, videoRef]);

  const confirm = useCallback(async () => {
    if ((step.kind !== "review" && step.kind !== "saving") || !labels) {
      return;
    }
    const { photoUrl, submitted } = step;
    setStep({ kind: "saving", photoUrl, submitted });
    try {
      const token = await getAccessToken();
      const result = await confirmReport(token, submitted.reportId, { ...labels, useForTraining });
      if (result.isHazard) {
        setShowHazard(true);
      }
      setStep({ kind: "done", result, durationMs: Math.round(performance.now() - openedAt.current) });
    } catch (error) {
      setStep({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric" });
    }
  }, [labels, step, useForTraining]);

  const restart = () => {
    openedAt.current = performance.now();
    setLabels(null);
    setShowHazard(false);
    setStep({ kind: "camera" });
  };

  return (
    <div className="flex flex-col gap-4">
      {showHazard && <HazardAlert onClose={() => setShowHazard(false)} />}

      {/* Always mounted so the camera stream stays attached; hidden outside the camera step. */}
      <section aria-labelledby="camera-heading" hidden={step.kind !== "camera"} className="flex flex-col gap-4">
          <h1 id="camera-heading" className="sr-only">
            {t("reportWaste")}
          </h1>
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
            {fix && isFixGood && `✓ ${t("locationReady", { accuracy: Math.round(fix.accuracyM) })}`}
          </p>
          <button type="button" onClick={() => void capture()} disabled={!canCapture} className={primaryButton}>
            📷 {t("capture")}
          </button>
          <p className="text-sm">{t("privacyNote")}</p>
      </section>

      {step.kind === "working" && (
        <div role="status" aria-live="polite" className="flex min-h-64 flex-col items-center justify-center gap-4 text-center">
          <div aria-hidden="true" className="h-12 w-12 animate-spin rounded-full border-4 border-ink border-t-transparent" />
          <p className="text-xl font-semibold">{t(step.message)}</p>
        </div>
      )}

      {(step.kind === "review" || step.kind === "saving") && labels && (
        <section aria-labelledby="review-heading" className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 id="review-heading" className="text-2xl font-extrabold">
              {language === "ar" ? step.submitted.analysis.title_ar : step.submitted.analysis.title_en}
            </h1>
            <span className="rounded-full bg-warn px-3 py-1 text-sm font-bold text-ink">{t("aiSuggestion")}</span>
          </div>
          {step.submitted.isDemo && <p className="rounded-lg bg-ink/10 p-2 text-sm font-semibold">{t("demoBadge")}</p>}
          <PhotoWithBoxes src={step.photoUrl} boxes={step.submitted.analysis.boxes} alt={t("aiSuggestion")} />
          <p className="text-lg">
            {language === "ar" ? step.submitted.analysis.reason_ar : step.submitted.analysis.reason_en}
          </p>
          <dl className="grid grid-cols-2 gap-2 text-base">
            <dt className="font-semibold">{t("riskToAnimals")}</dt>
            <dd>{LEVEL_LABELS[step.submitted.analysis.animal_risk][language]}</dd>
            <dt className="font-semibold">{t("confidence")}</dt>
            <dd>{LEVEL_LABELS[step.submitted.analysis.confidence][language]}</dd>
          </dl>
          <LabelEditor value={labels} onChange={setLabels} />
          <label className="flex min-h-12 items-center gap-3 text-base">
            <input type="checkbox" checked={useForTraining} onChange={(event) => setUseForTraining(event.target.checked)} className="h-6 w-6 accent-ink" />
            {t("keepForTraining")}
          </label>
          <button type="button" onClick={() => void confirm()} disabled={step.kind === "saving"} className={primaryButton}>
            {sameLabels(labels, {
              wastePresent: step.submitted.analysis.waste_present,
              wasteTypes: step.submitted.analysis.waste_types,
              amount: step.submitted.analysis.amount,
            })
              ? `✓ ${t("correct")}`
              : t("confirm")}
          </button>
        </section>
      )}

      {step.kind === "done" && (
        <section aria-labelledby="done-heading" className="flex flex-col gap-4 text-center">
          <h1 id="done-heading" className="text-3xl font-extrabold">
            {t("thanksTitle")}
          </h1>
          <p className="text-xl">
            {step.result.spotId === null
              ? t("thanksNoWaste")
              : step.result.merged
                ? t("thanksMerged", { count: step.result.reportCount ?? 2 })
                : t("thanksNew")}
          </p>
          {step.result.priority && (
            <div className="rounded-2xl border-2 border-ink p-4 text-start">
              <p className="text-lg font-bold">
                {t("priority")}: {LEVEL_LABELS[step.result.priority.level][language]}
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {step.result.priority.reasons.map((reason) => (
                  <li key={reason.code} className="rounded-full bg-ink/10 px-3 py-1 text-sm font-semibold">
                    {reason.text[language]}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {step.result.pointsAwarded > 0 && <p className="text-2xl font-extrabold">{t("pointsEarned", { points: step.result.pointsAwarded })}</p>}
          <p className="text-sm opacity-70">{Math.round(step.durationMs / 1000)} s</p>
          <button type="button" onClick={restart} className={primaryButton}>
            {t("reportAnother")}
          </button>
          <Link href="/" className={`${secondaryButton} flex items-center justify-center`}>
            {t("home")}
          </Link>
        </section>
      )}

      {step.kind === "error" && (
        <section role="alert" className="flex flex-col gap-4 text-center">
          <p className="text-xl font-semibold">{t(step.message)}</p>
          <button type="button" onClick={restart} className={primaryButton}>
            {t("retry")}
          </button>
          <Link href="/" className={`${secondaryButton} flex items-center justify-center`}>
            {t("home")}
          </Link>
        </section>
      )}
    </div>
  );
}
