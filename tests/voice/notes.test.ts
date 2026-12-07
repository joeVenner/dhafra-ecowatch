import { describe, expect, it } from "vitest";
import { latestVoiceNotes } from "@/lib/voice/notes";

describe("latestVoiceNotes", () => {
  it("keeps the first (newest) note per spot and skips empty rows", () => {
    const notes = latestVoiceNotes([
      { spot_id: "a", transcript_original: "newest", transcript_en: "newest", transcript_ar: null },
      { spot_id: "a", transcript_original: "older", transcript_en: null, transcript_ar: null },
      { spot_id: "b", transcript_original: null, transcript_en: null, transcript_ar: null },
      { spot_id: null, transcript_original: "orphan", transcript_en: null, transcript_ar: null },
    ]);
    expect([...notes.keys()]).toEqual(["a"]);
    expect(notes.get("a")).toEqual({ original: "newest", en: "newest", ar: null });
  });
});
