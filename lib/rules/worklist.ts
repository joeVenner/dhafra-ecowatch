import { levelRank } from "./priority";
import type { PriorityLevel } from "./types";

/** Responder worklist order (US-5): priority level, then score, then oldest first. */

export interface WorklistItem {
  readonly id: string;
  readonly priorityLevel: PriorityLevel;
  readonly priorityScore: number;
  readonly firstReportedAt: Date;
}

export function compareWorklistItems(a: WorklistItem, b: WorklistItem): number {
  const byLevel = levelRank(b.priorityLevel) - levelRank(a.priorityLevel);
  if (byLevel !== 0) {
    return byLevel;
  }
  const byScore = b.priorityScore - a.priorityScore;
  if (byScore !== 0) {
    return byScore;
  }
  const byAge = a.firstReportedAt.getTime() - b.firstReportedAt.getTime();
  if (byAge !== 0) {
    return byAge;
  }
  // Stable, deterministic tie-break so the list never reshuffles between refreshes.
  // Plain code-unit comparison: identical on server and client, unlike localeCompare.
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function sortWorklist<T extends WorklistItem>(items: readonly T[]): readonly T[] {
  return [...items].sort(compareWorklistItems);
}
