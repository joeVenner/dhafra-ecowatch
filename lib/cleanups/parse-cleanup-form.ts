import { z } from "zod";
import { MAX_BAGS_FILLED, MAX_KG_REMOVED } from "@/lib/cleanups/amounts";
import { isJpeg, MAX_IMAGE_BYTES, numberField } from "@/lib/reports/parse-report-form";
import type { LatLng } from "@/lib/rules/geo";

/**
 * Validates the multipart body of POST /api/spots/[id]/cleanups (spec US-6, section 10).
 * Pure: FormData in, typed result or a list of problems out.
 */

const MIN_IMAGE_BYTES = 1024;

/** Optional numeric field: absent or empty means "not given", anything else must be valid. */
const optionalNumber = (min: number, max: number, isInteger: boolean) =>
  z
    .string()
    .trim()
    .optional()
    .transform((value) => (value === undefined || value === "" ? undefined : Number(value)))
    .pipe(isInteger ? z.number().int().min(min).max(max).optional() : z.number().finite().min(min).max(max).optional());

const fieldsSchema = z.object({
  lat: numberField(-90, 90),
  lng: numberField(-180, 180),
  accuracy_m: numberField(0, 100_000),
  captured_at: z.iso.datetime({ offset: true }),
  kg_removed: optionalNumber(0, MAX_KG_REMOVED, false),
  bags_filled: optionalNumber(0, MAX_BAGS_FILLED, true),
});

export interface CleanupSubmission {
  readonly imageJpeg: Uint8Array;
  readonly location: LatLng;
  readonly gpsAccuracyM: number;
  readonly capturedAt: Date;
  readonly kgRemoved: number | null;
  readonly bagsFilled: number | null;
}

export type CleanupParseResult =
  | { readonly ok: true; readonly value: CleanupSubmission }
  | { readonly ok: false; readonly problems: readonly string[] };

function field(form: FormData, name: string): string | undefined {
  const value = form.get(name);
  return typeof value === "string" ? value : undefined;
}

export async function parseCleanupForm(form: FormData): Promise<CleanupParseResult> {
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
    lat: field(form, "lat"),
    lng: field(form, "lng"),
    accuracy_m: field(form, "accuracy_m"),
    captured_at: field(form, "captured_at"),
    kg_removed: field(form, "kg_removed"),
    bags_filled: field(form, "bags_filled"),
  });
  if (!fields.success) {
    problems.push(...fields.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`));
  }
  if (problems.length > 0 || !fields.success || !imageJpeg) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    value: {
      imageJpeg,
      location: { lat: fields.data.lat, lng: fields.data.lng },
      gpsAccuracyM: fields.data.accuracy_m,
      capturedAt: new Date(fields.data.captured_at),
      kgRemoved: fields.data.kg_removed ?? null,
      bagsFilled: fields.data.bags_filled ?? null,
    },
  };
}
