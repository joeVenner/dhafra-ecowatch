import { z } from "zod";

/** What the admin overview shows: live totals and the latest audited changes. */

export const overviewTotalsSchema = z.object({
  openSpots: z.number().int(),
  inProgressSpots: z.number().int(),
  cleanedSpots: z.number().int(),
  flaggedSpots: z.number().int(),
  needsReview: z.number().int(),
  reports: z.number().int(),
  activeStaff: z.number().int(),
  aiCallsToday: z.number().int(),
});
export type OverviewTotals = z.infer<typeof overviewTotalsSchema>;

export const activityKinds = ["role", "account", "assign", "spot"] as const;

export const activityEntrySchema = z.object({
  id: z.number().int(),
  kind: z.enum(activityKinds),
  from: z.string().nullable(),
  to: z.string().nullable(),
  actorEmail: z.string().nullable(),
  subjectEmail: z.string().nullable(),
  hasSpot: z.boolean(),
  at: z.string(),
});
export type ActivityEntry = z.infer<typeof activityEntrySchema>;

export const overviewResponseSchema = z.object({ totals: overviewTotalsSchema, activity: z.array(activityEntrySchema) });
export type OverviewResponse = z.infer<typeof overviewResponseSchema>;

export interface AuditRow {
  readonly id: number;
  readonly spot_id: string | null;
  readonly actor_id: string | null;
  readonly subject_id: string | null;
  readonly from_status: string | null;
  readonly to_status: string | null;
  readonly created_at: string;
}

function stripPrefix(value: string | null): string | null {
  return value === null ? null : value.replace(/^(role|account|assign):/, "");
}

/**
 * Audit rows to activity entries. Role, account and assignment changes carry a "role:"/"account:"/"assign:" prefix;
 * everything else is a spot status change. Emails only for named accounts; free-text notes are left out.
 */
export function toActivity(rows: readonly AuditRow[], emailsById: ReadonlyMap<string, string | null>): ActivityEntry[] {
  return rows.map((row) => {
    const marker = row.to_status ?? row.from_status ?? "";
    const kind = marker.startsWith("role:") ? "role" : marker.startsWith("account:") ? "account" : marker.startsWith("assign:") ? "assign" : "spot";
    return {
      id: row.id,
      kind,
      from: stripPrefix(row.from_status),
      to: stripPrefix(row.to_status),
      actorEmail: row.actor_id ? (emailsById.get(row.actor_id) ?? null) : null,
      subjectEmail: row.subject_id ? (emailsById.get(row.subject_id) ?? null) : null,
      hasSpot: row.spot_id !== null,
      at: row.created_at,
    };
  });
}
