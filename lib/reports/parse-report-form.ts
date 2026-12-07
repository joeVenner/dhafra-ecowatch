import { z } from "zod";
import type { LatLng } from "@/lib/rules/geo";

/**
 * Validates the multipart body of POST /api/reports (spec section 10).
 * Pure: takes FormData, returns a typed result or a list of problems.
 */

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MIN_IMAGE_BYTES = 1024;
const JPEG_MAGIC = [0xff, 0xd8, 0xff] as const;

/** A required numeric field: an empty string must fail, not coerce to 0. */
export const numberField = (min: number, max: number) =>
  z.string().trim().min(1).transform(Number).pipe(z.number().finite().min(min).max(max));

const fieldsSchema = z.object({
  lat: numberField(-90, 90),
  lng: numberField(-180, 180),
  accuracy_m: numberField(0, 100_000),
  captured_at: z.iso.datetime({ offset: true }),
  ui_language: z.enum(["ar", "en"]),
  channel: z.enum(["web", "qr"]).default("web"),
});

export interface ReportSubmission {
  readonly imageJpeg: Uint8Array;
  readonly location: LatLng;
  readonly gpsAccuracyM: number;
  readonly capturedAt: Date;
  readonly uiLanguage: "ar" | "en";
  readonly channel: "web" | "qr";
}

export type ParseResult =
  | { readonly ok: true; readonly value: ReportSubmission }
  | { readonly ok: false; readonly problems: readonly string[] };

export function isJpeg(bytes: Uint8Array): boolean {
  return JPEG_MAGIC.every((byte, index) => bytes[index] === byte);
}

export async function parseReportForm(form: FormData): Promise<ParseResult> {
  const problems: string[] = [];

  const image = form.get("image");
  let imageJpeg: Uint8Array | null = null;
  if (!(image instanceof Blob)) {
    problems.push("image: missing");
  } else if (image.size < MIN_IMAGE_BYTES || image.size > MAX_IMAGE_BYTES) {
    problems.push("image: size out of range");
  } else {
    const bytes = new Uint8Array(await image.arrayBuffer());
    if (isJpeg(bytes)) {
      imageJpeg = bytes;
    } else {
      problems.push("image: not a JPEG");
    }
  }

  const fields = fieldsSchema.safeParse({
    lat: form.get("lat") ?? undefined,
    lng: form.get("lng") ?? undefined,
    accuracy_m: form.get("accuracy_m") ?? undefined,
    captured_at: form.get("captured_at") ?? undefined,
    ui_language: form.get("ui_language") ?? undefined,
    channel: form.get("channel") ?? undefined,
  });
  if (!fields.success) {
    problems.push(...fields.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`));
  }

  if (problems.length > 0 || !fields.success || imageJpeg === null) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    value: {
      imageJpeg,
      location: { lat: fields.data.lat, lng: fields.data.lng },
      gpsAccuracyM: fields.data.accuracy_m,
      capturedAt: new Date(fields.data.captured_at),
      uiLanguage: fields.data.ui_language,
      channel: fields.data.channel,
    },
  };
}

/** EWKT accepted by PostGIS geography columns through PostgREST. */
export function toEwktPoint(point: LatLng): string {
  return `SRID=4326;POINT(${point.lng} ${point.lat})`;
}
