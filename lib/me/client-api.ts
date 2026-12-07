import { callApi } from "@/lib/report/client-api";
import { myReportsResponseSchema, type MyReport } from "./reports";

/** The caller's own report history. */
export async function getMyReports(token: string): Promise<readonly MyReport[]> {
  const body = await callApi("/api/me/reports", { headers: { Authorization: `Bearer ${token}` } }, myReportsResponseSchema);
  return body.reports;
}
