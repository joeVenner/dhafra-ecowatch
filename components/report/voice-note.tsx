"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/i18n-provider";
import type { MessageKey } from "@/lib/i18n/messages";
import { ReportApiError } from "@/lib/report/client-api";
import { getAccessToken } from "@/lib/supabase/browser";
import { submitVoiceNote, type VoiceTranscript } from "@/lib/voice/client-api";
import { MAX_VOICE_SECONDS } from "@/lib/voice/voice-form";

type State =
  | { readonly kind: "idle" }
  | { readonly kind: "recording"; readonly seconds: number }
  | { readonly kind: "recorded"; readonly audio: Blob; readonly url: string }
  | { readonly kind: "sending"; readonly audio: Blob; readonly url: string }
  | { readonly kind: "done"; readonly transcript: VoiceTranscript }
  | { readonly kind: "error"; readonly message: MessageKey; readonly audio: Blob | null; readonly url: string | null };

// Opus in WebM (Chrome, Firefox, Android); Safari records AAC in MP4.
const PREFERRED_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"] as const;

function pickMimeType(): string | undefined {
  return PREFERRED_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

const isRecordingSupported = (): boolean =>
  typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

/**
 * Optional voice note on the review step (US-3): record up to 60 s, listen back, send.
 * The reporter can skip it entirely; nothing here blocks confirming the report.
 */
export function VoiceNote({ reportId }: { readonly reportId: string }) {
  const { t, language } = useI18n();
  const [state, setState] = useState<State>({ kind: "idle" });
  const [keepVoice, setKeepVoice] = useState(false);
  const [isSupported] = useState(isRecordingSupported);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const urlRef = useRef<string | null>(null);

  const releaseMicrophone = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };
  const setAudioUrl = (url: string | null) => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
    }
    urlRef.current = url;
  };

  // Stop the microphone and free the recording if the reporter leaves mid-way.
  useEffect(
    () => () => {
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }
      releaseMicrophone();
      setAudioUrl(null);
    },
    [],
  );

  // Tick the visible timer and stop at the limit.
  const isRecording = state.kind === "recording";
  useEffect(() => {
    if (!isRecording) {
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAt) / 1000);
      if (seconds >= MAX_VOICE_SECONDS) {
        recorderRef.current?.stop();
      } else {
        setState((current) => (current.kind === "recording" ? { kind: "recording", seconds } : current));
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  if (!isSupported) {
    return <p className="text-sm">{t("voiceUnsupported")}</p>;
  }

  const start = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState({ kind: "error", message: "voiceMicDenied", audio: null, url: null });
      return;
    }
    streamRef.current = stream;
    setAudioUrl(null);
    const recorder = new MediaRecorder(stream, { mimeType: pickMimeType() });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    };
    recorder.onstop = () => {
      releaseMicrophone();
      const audio = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      const url = URL.createObjectURL(audio);
      setAudioUrl(url);
      setState({ kind: "recorded", audio, url });
    };
    recorderRef.current = recorder;
    recorder.start();
    setState({ kind: "recording", seconds: 0 });
  };

  const send = async (audio: Blob, url: string) => {
    setState({ kind: "sending", audio, url });
    try {
      const token = await getAccessToken();
      const transcript = await submitVoiceNote(token, reportId, audio, keepVoice);
      setAudioUrl(null);
      setState({ kind: "done", transcript });
    } catch (error) {
      setState({ kind: "error", message: error instanceof ReportApiError ? error.messageKey : "errorGeneric", audio, url });
    }
  };

  const button =
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 font-bold focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60";

  if (state.kind === "done") {
    const translated = language === "ar" ? state.transcript.ar : state.transcript.en;
    return (
      <section aria-labelledby="voice-heading" className="flex flex-col gap-2 rounded-2xl border-2 border-ink/20 p-4">
        <h2 id="voice-heading" className="text-lg font-bold">
          <span aria-hidden="true">✓ </span>
          {t("voiceAdded")}
        </h2>
        <p className="text-sm font-semibold">{t("voiceYouSaid")}</p>
        <p dir="auto" className="text-base">
          {translated ?? state.transcript.original}
        </p>
      </section>
    );
  }

  // The recording available to play back and send, if any (kept after a failed send).
  const clip: { readonly audio: Blob; readonly url: string } | null =
    state.kind === "recorded" || state.kind === "sending"
      ? { audio: state.audio, url: state.url }
      : state.kind === "error" && state.audio && state.url
        ? { audio: state.audio, url: state.url }
        : null;

  return (
    <section aria-labelledby="voice-heading" className="flex flex-col gap-3 rounded-2xl border-2 border-ink/20 p-4">
      <h2 id="voice-heading" className="text-lg font-bold">
        {t("voiceTitle")}
      </h2>
      <p className="text-sm">{t("voiceHint")}</p>

      {state.kind === "recording" ? (
        <>
          <p role="status" className="font-semibold">
            <span aria-hidden="true" className="me-2 inline-block h-3 w-3 animate-pulse rounded-full bg-danger motion-reduce:animate-none" />
            {t("voiceRecording", { seconds: state.seconds, max: MAX_VOICE_SECONDS })}
          </p>
          <button type="button" onClick={() => recorderRef.current?.stop()} className={`${button} bg-danger text-white`}>
            <span aria-hidden="true">■</span>
            {t("voiceStop")}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => void start()}
          disabled={state.kind === "sending"}
          className={`${button} border-2 border-ink`}
        >
          <span aria-hidden="true">🎙</span>
          {clip ? t("voiceRetry") : t("voiceRecord")}
        </button>
      )}

      {clip && (
        <>
          <audio controls src={clip.url} className="w-full" />
          <label className="flex min-h-12 items-center gap-3 text-sm">
            <input type="checkbox" checked={keepVoice} onChange={(event) => setKeepVoice(event.target.checked)} className="h-6 w-6 shrink-0 accent-ink" />
            {t("voiceKeep")}
          </label>
          <button
            type="button"
            onClick={() => void send(clip.audio, clip.url)}
            disabled={state.kind === "sending"}
            aria-busy={state.kind === "sending"}
            className={`${button} bg-ink text-sand`}
          >
            {state.kind === "sending" ? t("voiceSending") : t("voiceSend")}
          </button>
        </>
      )}

      {state.kind === "error" && (
        <p role="alert" className="rounded-lg border-2 border-danger p-3 font-semibold text-danger">
          {t(state.message)}
        </p>
      )}
    </section>
  );
}
