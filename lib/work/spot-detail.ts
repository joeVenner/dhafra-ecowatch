import { z } from "zod";
import { boxSchema } from "@/lib/ai/schemas";
import { worklistEntrySchema } from "@/lib/responders/worklist";
import { AMOUNTS, ANIMAL_RISKS, CLEANUP_VERDICTS, CONFIDENCE, HAZARD_DETAILS, SPOT_STATUSES, WASTE_TYPES } from "@/lib/rules/types";
import { voiceNoteSchema } from "@/lib/voice/notes";

/**
 * One spot in full for workers (GET /api/work/spots/[id]): the worklist entry plus every
 * recent report with its photo and stored AI description, clean-up attempts and history.
 * Schemas only (safe for the browser); the server-side mapping is in spot-detail-mapping.ts.
 * Never carries reporter ids, storage paths or per-report locations.
 */

/** Reports and photos sent per spot; the rest are counted, not signed. */
export const SPOT_DETAIL_REPORT_LIMIT = 12;
export const SPOT_DETAIL_CLEANUP_LIMIT = 10;
export const SPOT_DETAIL_TIMELINE_LIMIT = 30;

const bilingual = z.object({ en: z.string(), ar: z.string() });

export const aiDescriptionSchema = z.object({
  /** "sample": text written by the demo seed (model "sample-data"), never shown as AI output. */
  source: z.enum(["model", "sample"]),
  title: bilingual,
  reason: bilingual,
  confidence: z.enum(CONFIDENCE),
  wasteTypes: z.array(z.enum(WASTE_TYPES)),
  amount: z.enum(AMOUNTS),
  animalRisk: z.enum(ANIMAL_RISKS),
  hazardDetail: z.enum(HAZARD_DETAILS),
  boxes: z.array(boxSchema),
});
export type AiDescription = z.infer<typeof aiDescriptionSchema>;

export const confirmedLabelsSchema = z.object({
  wastePresent: z.boolean(),
  wasteTypes: z.array(z.enum(WASTE_TYPES)),
  amount: z.enum(AMOUNTS).nullable(),
});
export type ConfirmedLabels = z.infer<typeof confirmedLabelsSchema>;

export const spotReportSchema = z.object({
  id: z.string(),
  capturedAt: z.string(),
  gpsAccuracyM: z.number(),
  photoUrl: z.string().nullable(),
  ai: aiDescriptionSchema.nullable(),
  confirmed: confirmedLabelsSchema.nullable(),
  voiceNote: voiceNoteSchema.nullable(),
});
export type SpotReport = z.infer<typeof spotReportSchema>;

export const spotCleanupSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  afterPhotoUrl: z.string().nullable(),
  aiVerdict: z.enum(CLEANUP_VERDICTS).nullable(),
  humanVerdict: z.enum(["confirmed", "disagreed"]).nullable(),
  kgRemoved: z.number().nullable(),
  bagsFilled: z.number().int().nullable(),
});
export type SpotCleanup = z.infer<typeof spotCleanupSchema>;

export const timelineEventSchema = z.object({
  at: z.string(),
  fromStatus: z.enum(SPOT_STATUSES).nullable(),
  toStatus: z.enum(SPOT_STATUSES).nullable(),
});
export type TimelineEvent = z.infer<typeof timelineEventSchema>;

export const spotDetailSchema = z.object({
  spot: worklistEntrySchema.extend({ isSample: z.boolean(), lastReportedAt: z.string() }),
  reports: z.array(spotReportSchema),
  /** More reports exist than were sent. */
  hasMoreReports: z.boolean(),
  cleanups: z.array(spotCleanupSchema),
  timeline: z.array(timelineEventSchema),
});
export type SpotDetail = z.infer<typeof spotDetailSchema>;
