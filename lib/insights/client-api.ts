import { callApi } from "@/lib/report/client-api";
import { insightsSchema, type Insights } from "./aggregate";

/** Public insights; no sign-in needed. */
export function getInsights(): Promise<Insights> {
  return callApi("/api/insights", {}, insightsSchema);
}
