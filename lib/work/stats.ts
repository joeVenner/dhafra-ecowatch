import { z } from "zod";

/** A worker's own numbers: verified clean-ups and their impact, points and current assignments. */

export const workStatsSchema = z.object({
  cleanups: z.number().int(),
  kgRemoved: z.number(),
  bagsFilled: z.number().int(),
  points: z.number().int(),
  assignedNow: z.number().int(),
});
export type WorkStats = z.infer<typeof workStatsSchema>;

export const cleanupRowSchema = z.object({
  ai_verdict: z.string().nullable(),
  human_verdict: z.string().nullable(),
  // numeric columns can arrive as strings
  kg_removed: z.union([z.number(), z.string()]).nullable(),
  bags_filled: z.number().int().nullable(),
});
export type CleanupRow = z.infer<typeof cleanupRowSchema>;

/** Only clean-ups the worker confirmed on an AI "cleaned" verdict count (the same rule that closes a spot). */
export function summarizeCleanups(rows: readonly CleanupRow[]): Pick<WorkStats, "cleanups" | "kgRemoved" | "bagsFilled"> {
  const verified = rows.filter((row) => row.ai_verdict === "cleaned" && row.human_verdict === "confirmed");
  const kg = verified.reduce((total, row) => total + (Number(row.kg_removed) || 0), 0);
  return {
    cleanups: verified.length,
    // numeric columns arrive as strings; one decimal is enough for a person to read.
    kgRemoved: Math.round(kg * 10) / 10,
    bagsFilled: verified.reduce((total, row) => total + (row.bags_filled ?? 0), 0),
  };
}
