import { z } from "zod";
import { AMOUNTS, ANIMAL_RISKS, CLEANUP_VERDICTS, LIGHTING, PLAUSIBILITY, PRIORITY_LEVELS, SCENES, WASTE_TYPES } from "@/lib/rules/types";

/**
 * The offline evaluation dataset (spec 11.2): `eval/labels.json`. Paths are relative to
 * `eval/`. Every image is labelled by a person; generated images are always marked so.
 */

export const EVAL_SOURCES = ["generated", "public", "own"] as const;
export type EvalSource = (typeof EVAL_SOURCES)[number];

/** Headline numbers use real photos only (spec 11.3). */
export const REAL_SOURCES: readonly EvalSource[] = ["public", "own"];

const relativePath = z
  .string()
  .regex(/^[\w-][\w./-]*\.(jpe?g)$/i, "a relative .jpg path inside eval/")
  .refine((path) => !path.split("/").includes(".."), "no parent directories");

export const imageLabelSchema = z
  .object({
    file: relativePath,
    source: z.enum(EVAL_SOURCES),
    split: z.enum(["test", "dev"]).default("test"),
    waste_present: z.boolean(),
    plausibility: z.enum(PLAUSIBILITY),
    waste_types: z.array(z.enum(WASTE_TYPES)),
    amount: z.enum(AMOUNTS),
    animal_risk: z.enum(ANIMAL_RISKS),
    scene: z.enum(SCENES),
    lighting: z.enum(LIGHTING),
    expected_min_priority: z.enum(PRIORITY_LEVELS),
    labeller: z.string().min(1),
    notes: z.string().default(""),
    /** Optional second, independent label for agreement (spec 11.3: 30 images). */
    second_label: z
      .object({ labeller: z.string().min(1), waste_present: z.boolean(), main_type: z.enum(WASTE_TYPES).nullable() })
      .optional(),
  })
  .strict();
export type ImageLabel = z.infer<typeof imageLabelSchema>;

export const pairLabelSchema = z
  .object({
    pair_id: z.string().regex(/^[\w-]+$/),
    source: z.enum(EVAL_SOURCES),
    before: relativePath,
    after: relativePath,
    spot_waste_types: z.array(z.enum(WASTE_TYPES)),
    expected_verdict: z.enum(CLEANUP_VERDICTS),
    same_location: z.boolean(),
    labeller: z.string().min(1),
    notes: z.string().default(""),
  })
  .strict();
export type PairLabel = z.infer<typeof pairLabelSchema>;

export const datasetSchema = z
  .object({
    images: z.array(imageLabelSchema),
    pairs: z.array(pairLabelSchema).default([]),
  })
  .strict();
export type EvalDataset = z.infer<typeof datasetSchema>;
