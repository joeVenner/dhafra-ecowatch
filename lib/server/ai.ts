import "server-only";
import { createOpenAiClient, type AiClient } from "@/lib/ai/client";
import { createMockAiClient } from "@/lib/ai/mock";
import { getServerConfig } from "./config";

let client: AiClient | null = null;

/** The real AI client, or the deterministic mock in demo mode. */
export function getAiClient(): AiClient {
  if (client) {
    return client;
  }
  const config = getServerConfig();
  client = config.isDemoMode
    ? createMockAiClient()
    : createOpenAiClient({
        baseUrl: config.ai.baseUrl,
        apiKey: config.ai.apiKey,
        visionModel: config.ai.visionModel,
        textModel: config.ai.textModel,
        transcribeModel: config.ai.transcribeModel,
        reasoningEffort: config.ai.reasoningEffort,
      });
  return client;
}
