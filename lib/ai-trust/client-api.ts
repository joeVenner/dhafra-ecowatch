import { callApi } from "@/lib/report/client-api";
import { aiTrustSchema, type AiTrust } from "./aggregate";

/** Public AI trust totals; no sign-in needed. */
export function getAiTrust(): Promise<AiTrust> {
  return callApi("/api/ai-trust", {}, aiTrustSchema);
}
