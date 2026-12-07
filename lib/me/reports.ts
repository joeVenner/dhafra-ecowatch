import { z } from "zod";
import { PRIORITY_LEVELS, WASTE_TYPES } from "@/lib/rules/types";

/** The reporter's own report history: what they reported and what happened to it. */

export const MY_REPORTS_LIMIT = 20;

/** What the reporter sees for a spot. "flagged" (held for admin review) is shown as "checking". */
export const MY_REPORT_STATUSES = ["open", "in_progress", "cleaned", "checking"] as const;
export type MyReportStatus = (typeof MY_REPORT_STATUSES)[number];

export const myReportSchema = z.object({
  reportedAt: z.string(),
  status: z.enum(MY_REPORT_STATUSES),
  wasteTypes: z.array(z.enum(WASTE_TYPES)),
  priorityLevel: z.enum(PRIORITY_LEVELS),
  reportCount: z.number().int().min(1),
});
export type MyReport = z.infer<typeof myReportSchema>;

export const myReportsResponseSchema = z.object({ reports: z.array(myReportSchema) });

/** Row shape from `reports` joined to its spot. */
export interface MyReportRow {
  readonly created_at: string;
  readonly spot: {
    readonly status: string;
    readonly waste_types: readonly string[] | null;
    readonly priority_level: string;
    readonly report_count: number;
  } | null;
}

export function toMyReportStatus(spotStatus: string): MyReportStatus | null {
  switch (spotStatus) {
    case "open":
      return "open";
    case "claimed":
    case "pending_review":
      return "in_progress";
    case "cleaned":
      return "cleaned";
    case "flagged":
      return "checking";
    default:
      return null;
  }
}

/** Maps joined rows to the response; rows without a spot or with unexpected values are dropped. */
export function toMyReports(rows: readonly MyReportRow[]): MyReport[] {
  const reports: MyReport[] = [];
  for (const row of rows) {
    if (!row.spot) {
      continue;
    }
    const status = toMyReportStatus(row.spot.status);
    const parsed = myReportSchema.safeParse({
      reportedAt: row.created_at,
      status,
      wasteTypes: row.spot.waste_types ?? [],
      priorityLevel: row.spot.priority_level,
      reportCount: row.spot.report_count,
    });
    if (parsed.success) {
      reports.push(parsed.data);
    }
  }
  if (reports.length < rows.length) {
    console.warn(`[me/reports] dropped ${rows.length - reports.length} of ${rows.length} rows without a valid spot`);
  }
  return reports;
}
