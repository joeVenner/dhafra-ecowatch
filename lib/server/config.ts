import "server-only";
import { z } from "zod";

/**
 * Server configuration, validated once from environment variables.
 * Fails fast with a clear message instead of running with a half-set environment.
 */

const positiveInt = z.coerce.number().int().positive();

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  DEMO_MODE: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  AI_BASE_URL: z.url().default("https://api.openai.com/v1"),
  AI_API_KEY: z.string().default(""),
  AI_VISION_MODEL: z.string().default(""),
  AI_TEXT_MODEL: z.string().default(""),
  AI_TRANSCRIBE_MODEL: z.string().default(""),
  AI_REASONING_EFFORT: z.enum(["", "minimal", "low", "medium", "high"]).default(""),
  AI_DAILY_CALL_CAP: positiveInt.default(500),
  // Dollar budget for the newer AI tools (planner, hotspots, assistant); reporting is not affected.
  AI_DAILY_BUDGET_USD: z.coerce.number().positive().max(1000).default(10),
  AI_TOOL_CALLS_PER_USER_PER_HOUR: positiveInt.default(20),
  AI_TOOL_DAILY_USD_PER_USER: z.coerce.number().positive().max(1000).default(2),
  // Text model prices in USD per million tokens. Defaults are deliberately high (they only make
  // the budget stricter); set them to the provider's list price for the configured model.
  AI_TEXT_PRICE_IN_PER_MTOK: z.coerce.number().positive().default(5),
  AI_TEXT_PRICE_OUT_PER_MTOK: z.coerce.number().positive().default(20),
  DEDUP_RADIUS_M: positiveInt.default(50),
  PUBLIC_LOCATION_DECIMALS: z.coerce.number().int().min(0).max(4).default(3),
  // Server-side cache for public aggregates; 0 turns it off (end-to-end tests).
  PUBLIC_CACHE_SECONDS: z.coerce.number().int().min(0).max(3600).default(60),
  MAX_GPS_ACCURACY_M: positiveInt.default(100),
  MAX_CAPTURE_AGE_S: positiveInt.default(120),
  REPORTS_PER_DEVICE_PER_HOUR: positiveInt.default(10),
  RESPONDER_INVITE_CODE: z.string().default(""),
});

export interface ServerConfig {
  readonly supabaseUrl: string;
  readonly supabaseServiceRoleKey: string;
  readonly isDemoMode: boolean;
  readonly ai: {
    readonly baseUrl: string;
    readonly apiKey: string;
    readonly visionModel: string;
    readonly textModel: string;
    readonly transcribeModel: string;
    readonly reasoningEffort: "minimal" | "low" | "medium" | "high" | null;
    readonly dailyCallCap: number;
    readonly dailyBudgetUsd: number;
    readonly toolCallsPerUserPerHour: number;
    readonly toolDailyUsdPerUser: number;
    readonly textPrices: { readonly inputPerMTok: number; readonly outputPerMTok: number };
  };
  readonly dedupRadiusM: number;
  readonly publicLocationDecimals: number;
  readonly publicCacheSeconds: number;
  readonly maxGpsAccuracyM: number;
  readonly maxCaptureAgeS: number;
  readonly reportsPerUserPerHour: number;
  readonly responderInviteCode: string;
}

let cached: ServerConfig | null = null;

/** @throws Error naming the invalid variables (never their values). */
export function getServerConfig(): ServerConfig {
  if (cached) {
    return cached;
  }
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid server environment: ${names}`);
  }
  const env = parsed.data;
  const isAiConfigured = env.AI_API_KEY !== "" && env.AI_VISION_MODEL !== "";
  if (!env.DEMO_MODE && !isAiConfigured) {
    throw new Error("Invalid server environment: AI_API_KEY and AI_VISION_MODEL are required unless DEMO_MODE=true");
  }
  cached = {
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    isDemoMode: env.DEMO_MODE,
    ai: {
      baseUrl: env.AI_BASE_URL,
      apiKey: env.AI_API_KEY,
      visionModel: env.AI_VISION_MODEL,
      textModel: env.AI_TEXT_MODEL,
      transcribeModel: env.AI_TRANSCRIBE_MODEL,
      reasoningEffort: env.AI_REASONING_EFFORT === "" ? null : env.AI_REASONING_EFFORT,
      dailyCallCap: env.AI_DAILY_CALL_CAP,
      dailyBudgetUsd: env.AI_DAILY_BUDGET_USD,
      toolCallsPerUserPerHour: env.AI_TOOL_CALLS_PER_USER_PER_HOUR,
      toolDailyUsdPerUser: env.AI_TOOL_DAILY_USD_PER_USER,
      textPrices: { inputPerMTok: env.AI_TEXT_PRICE_IN_PER_MTOK, outputPerMTok: env.AI_TEXT_PRICE_OUT_PER_MTOK },
    },
    dedupRadiusM: env.DEDUP_RADIUS_M,
    publicLocationDecimals: env.PUBLIC_LOCATION_DECIMALS,
    publicCacheSeconds: env.PUBLIC_CACHE_SECONDS,
    maxGpsAccuracyM: env.MAX_GPS_ACCURACY_M,
    maxCaptureAgeS: env.MAX_CAPTURE_AGE_S,
    reportsPerUserPerHour: env.REPORTS_PER_DEVICE_PER_HOUR,
    responderInviteCode: env.RESPONDER_INVITE_CODE,
  };
  return cached;
}
