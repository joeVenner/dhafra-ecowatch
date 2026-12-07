import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, isJpeg, parseReportForm, toEwktPoint } from "@/lib/reports/parse-report-form";

function jpegBlob(size = 4096): Blob {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return new Blob([bytes], { type: "image/jpeg" });
}

function form(overrides: Record<string, string | Blob | null> = {}): FormData {
  const values: Record<string, string | Blob | null> = {
    image: jpegBlob(),
    lat: "23.0412",
    lng: "53.7957",
    accuracy_m: "12.5",
    captured_at: "2026-12-12T09:59:30.000Z",
    ui_language: "ar",
    ...overrides,
  };
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value !== null) {
      data.append(key, value);
    }
  }
  return data;
}

describe("parseReportForm", () => {
  it("accepts a valid submission", async () => {
    const result = await parseReportForm(form());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.location).toEqual({ lat: 23.0412, lng: 53.7957 });
      expect(result.value.gpsAccuracyM).toBe(12.5);
      expect(result.value.channel).toBe("web");
      expect(result.value.capturedAt.toISOString()).toBe("2026-12-12T09:59:30.000Z");
    }
  });

  it("rejects a missing image", async () => {
    const result = await parseReportForm(form({ image: null }));
    expect(result).toEqual({ ok: false, problems: ["image: missing"] });
  });

  it("rejects non-JPEG bytes even with a JPEG content type", async () => {
    const png = new Blob([new Uint8Array(4096).fill(0x89)], { type: "image/jpeg" });
    const result = await parseReportForm(form({ image: png }));
    expect(result.ok).toBe(false);
  });

  it("rejects images that are too small or too large", async () => {
    expect((await parseReportForm(form({ image: jpegBlob(100) }))).ok).toBe(false);
    expect((await parseReportForm(form({ image: jpegBlob(MAX_IMAGE_BYTES + 1) }))).ok).toBe(false);
  });

  it("rejects out-of-range coordinates and bad fields", async () => {
    expect((await parseReportForm(form({ lat: "91" }))).ok).toBe(false);
    expect((await parseReportForm(form({ lng: "abc" }))).ok).toBe(false);
    expect((await parseReportForm(form({ accuracy_m: "-1" }))).ok).toBe(false);
    expect((await parseReportForm(form({ captured_at: "yesterday" }))).ok).toBe(false);
    expect((await parseReportForm(form({ ui_language: "fr" }))).ok).toBe(false);
    expect((await parseReportForm(form({ channel: "whatsapp" }))).ok).toBe(false);
  });

  it("rejects empty numeric fields instead of reading them as 0", async () => {
    expect((await parseReportForm(form({ accuracy_m: "" }))).ok).toBe(false);
    expect((await parseReportForm(form({ lat: " " }))).ok).toBe(false);
  });

  it("rejects missing fields", async () => {
    const result = await parseReportForm(form({ lat: null, lng: null }));
    expect(result.ok).toBe(false);
  });
});

describe("helpers", () => {
  it("detects JPEG magic bytes", () => {
    expect(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xdb]))).toBe(true);
    expect(isJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
    expect(isJpeg(new Uint8Array([]))).toBe(false);
  });

  it("writes EWKT with longitude first", () => {
    expect(toEwktPoint({ lat: 23.04, lng: 53.79 })).toBe("SRID=4326;POINT(53.79 23.04)");
  });
});
