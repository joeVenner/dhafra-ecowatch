import { z } from "zod";

/** A reporter's voice note as responders see it: the original plus translations. */
export const voiceNoteSchema = z.object({
  original: z.string(),
  en: z.string().nullable(),
  ar: z.string().nullable(),
});
export type VoiceNote = z.infer<typeof voiceNoteSchema>;

export interface VoiceNoteRow {
  readonly spot_id: string | null;
  readonly transcript_original: string | null;
  readonly transcript_en: string | null;
  readonly transcript_ar: string | null;
}

/** The newest voice note per spot. Rows must be ordered newest first. */
export function latestVoiceNotes(rows: readonly VoiceNoteRow[]): ReadonlyMap<string, VoiceNote> {
  const notes = new Map<string, VoiceNote>();
  for (const row of rows) {
    if (!row.spot_id || !row.transcript_original || notes.has(row.spot_id)) {
      continue;
    }
    notes.set(row.spot_id, { original: row.transcript_original, en: row.transcript_en, ar: row.transcript_ar });
  }
  return notes;
}
