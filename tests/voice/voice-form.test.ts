import { describe, expect, it } from "vitest";
import { hasAudioSignature, MAX_VOICE_BYTES, normaliseVoiceMime, parseVoiceForm, voiceExtension } from "@/lib/voice/voice-form";

function form(audio: Blob | string | null, keep?: string): FormData {
  const data = new FormData();
  if (audio !== null) {
    data.append("audio", audio);
  }
  if (keep !== undefined) {
    data.append("keep_voice", keep);
  }
  return data;
}
const EBML = [0x1a, 0x45, 0xdf, 0xa3];
const audio = (size = 4096, type = "audio/webm;codecs=opus", header: readonly number[] = EBML) => {
  const bytes = new Uint8Array(size);
  bytes.set(header.slice(0, size));
  return new Blob([bytes], { type });
};

describe("normaliseVoiceMime", () => {
  it("strips codecs and accepts known types", () => {
    expect(normaliseVoiceMime("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(normaliseVoiceMime("AUDIO/MP4")).toBe("audio/mp4");
    expect(normaliseVoiceMime("video/webm")).toBeNull();
    expect(normaliseVoiceMime("")).toBeNull();
  });
  it("maps to file extensions", () => {
    expect(voiceExtension("audio/mp4")).toBe("m4a");
  });
});

describe("parseVoiceForm", () => {
  it("accepts a recording and defaults keep_voice to false", async () => {
    const result = await parseVoiceForm(form(audio()));
    expect(result.ok && result.value.keepVoice).toBe(false);
    expect(result.ok && result.value.mimeType).toBe("audio/webm");
    expect(result.ok && result.value.audio.byteLength).toBe(4096);
  });
  it("reads the keep_voice opt-in", async () => {
    const result = await parseVoiceForm(form(audio(), "true"));
    expect(result.ok && result.value.keepVoice).toBe(true);
  });
  it.each([
    ["missing audio", form(null), "audio_missing"],
    ["text instead of a file", form("hello"), "audio_missing"],
    ["wrong type", form(audio(4096, "image/png")), "audio_type"],
    ["too small", form(audio(10)), "audio_size"],
    ["too big", form(audio(MAX_VOICE_BYTES + 1)), "audio_size"],
    ["bad opt-in value", form(audio(), "yes"), "keep_voice"],
    ["bytes that are not the declared type", form(audio(4096, "audio/webm", [0x89, 0x50, 0x4e, 0x47])), "audio_type"],
  ])("rejects %s", async (_name, data, problem) => {
    expect(await parseVoiceForm(data)).toEqual({ ok: false, problem });
  });
});

describe("hasAudioSignature", () => {
  const bytes = (text: string, offset = 0) => {
    const array = new Uint8Array(16);
    array.set([...text].map((char) => char.charCodeAt(0)), offset);
    return array;
  };
  it("recognises each container", () => {
    expect(hasAudioSignature(bytes("ftypM4A ", 4), "audio/mp4")).toBe(true);
    expect(hasAudioSignature(bytes("OggS"), "audio/ogg")).toBe(true);
    const wav = bytes("RIFF");
    wav.set([..."WAVE"].map((char) => char.charCodeAt(0)), 8);
    expect(hasAudioSignature(wav, "audio/wav")).toBe(true);
    expect(hasAudioSignature(bytes("ID3"), "audio/mpeg")).toBe(true);
    expect(hasAudioSignature(new Uint8Array([0xff, 0xfb, 0, 0]), "audio/mpeg")).toBe(true);
  });
  it("rejects a mismatch", () => {
    expect(hasAudioSignature(bytes("OggS"), "audio/webm")).toBe(false);
    expect(hasAudioSignature(new Uint8Array(0), "audio/mp4")).toBe(false);
  });
});
