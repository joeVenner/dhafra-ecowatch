/**
 * Voice note upload (US-3): one short recording per report, transcribed and translated.
 * Audio is only stored when the reporter opts in ("keep my voice to improve the AI").
 */

/** About 60 s of Opus speech is well under 1 MB; the audio bucket accepts up to 5 MB. */
export const MAX_VOICE_BYTES = 5 * 1024 * 1024;
export const MIN_VOICE_BYTES = 1024;
export const MAX_VOICE_SECONDS = 60;

export const VOICE_MIME_TYPES = ["audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg", "audio/wav"] as const;
export type VoiceMimeType = (typeof VOICE_MIME_TYPES)[number];

const EXTENSIONS: Readonly<Record<VoiceMimeType, string>> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
};

export interface VoiceSubmission {
  readonly audio: Uint8Array;
  readonly mimeType: VoiceMimeType;
  readonly keepVoice: boolean;
}

export type VoiceParseResult = { readonly ok: true; readonly value: VoiceSubmission } | { readonly ok: false; readonly problem: string };

/** "audio/webm;codecs=opus" → "audio/webm"; unknown types → null. Safari records audio/mp4. */
export function normaliseVoiceMime(type: string): VoiceMimeType | null {
  const base = type.split(";")[0].trim().toLowerCase();
  return (VOICE_MIME_TYPES as readonly string[]).includes(base) ? (base as VoiceMimeType) : null;
}

export function voiceExtension(mimeType: VoiceMimeType): string {
  return EXTENSIONS[mimeType];
}

/**
 * Checks the file's first bytes match its declared type, so a stored "audio" object is
 * really audio (the browser-declared type alone can be anything).
 */
export function hasAudioSignature(bytes: Uint8Array, mimeType: VoiceMimeType): boolean {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  switch (mimeType) {
    case "audio/webm":
      return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
    case "audio/mp4":
      return ascii(4, 8) === "ftyp";
    case "audio/ogg":
      return ascii(0, 4) === "OggS";
    case "audio/wav":
      return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WAVE";
    case "audio/mpeg":
      return ascii(0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  }
}

export async function parseVoiceForm(form: FormData): Promise<VoiceParseResult> {
  const audio = form.get("audio");
  if (!(audio instanceof Blob)) {
    return { ok: false, problem: "audio_missing" };
  }
  const mimeType = normaliseVoiceMime(audio.type);
  if (!mimeType) {
    return { ok: false, problem: "audio_type" };
  }
  if (audio.size < MIN_VOICE_BYTES || audio.size > MAX_VOICE_BYTES) {
    return { ok: false, problem: "audio_size" };
  }
  const keep = form.get("keep_voice");
  if (keep !== null && keep !== "true" && keep !== "false") {
    return { ok: false, problem: "keep_voice" };
  }
  const bytes = new Uint8Array(await audio.arrayBuffer());
  if (!hasAudioSignature(bytes, mimeType)) {
    return { ok: false, problem: "audio_type" };
  }
  return { ok: true, value: { audio: bytes, mimeType, keepVoice: keep === "true" } };
}
