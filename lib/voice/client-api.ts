import { z } from "zod";
import { callApi } from "@/lib/report/client-api";

export const voiceTranscriptSchema = z.object({
  language: z.string().nullable(),
  original: z.string(),
  en: z.string().nullable(),
  ar: z.string().nullable(),
});
export type VoiceTranscript = z.infer<typeof voiceTranscriptSchema>;

const voiceResultSchema = z.object({ transcript: voiceTranscriptSchema, keptVoice: z.boolean() });

/** Uploads a recorded voice note for the caller's own report. */
export async function submitVoiceNote(token: string, reportId: string, audio: Blob, keepVoice: boolean): Promise<VoiceTranscript> {
  const form = new FormData();
  form.append("audio", audio, "voice");
  form.append("keep_voice", String(keepVoice));
  const result = await callApi(
    `/api/reports/${encodeURIComponent(reportId)}/voice`,
    { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form },
    voiceResultSchema,
  );
  return result.transcript;
}
