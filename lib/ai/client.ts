import OpenAI from "openai";
import type { z } from "zod";
import {
  ASK_SYSTEM_PROMPT,
  askUserText,
  MISSION_SYSTEM_PROMPT,
  missionUserText,
  PREVENTION_SYSTEM_PROMPT,
  preventionUserText,
  VERIFY_SYSTEM_PROMPT,
  VISION_SYSTEM_PROMPT,
  VOICE_SLOTS_SYSTEM_PROMPT,
  voiceSlotsUserText,
  verifyUserText,
  visionUserText,
  ASSIGN_HINT_SYSTEM_PROMPT,
  assignHintUserText,
} from "./prompts";
import {
  ASK_JSON_SCHEMA,
  askQuerySchema,
  type AskQuery,
  MISSION_JSON_SCHEMA,
  missionBriefingSchema,
  type MissionBriefing,
  ASSIGN_HINT_JSON_SCHEMA,
  assignHintSchema,
  type AssignHint,
  PREVENTION_JSON_SCHEMA,
  preventionDraftSchema,
  type PreventionDraft,
  VERIFY_JSON_SCHEMA,
  VISION_JSON_SCHEMA,
  VOICE_SLOTS_JSON_SCHEMA,
  verifyAnalysisSchema,
  visionAnalysisSchema,
  voiceSlotsSchema,
  type VerifyAnalysis,
  type VisionAnalysis,
  type VoiceSlots,
} from "./schemas";

/**
 * The single gateway to the AI provider (any OpenAI-compatible API).
 * Every call: strict JSON schema, 30 s timeout, one retry, output re-validated with Zod.
 * The app never parses free text from a model.
 */

export interface AiCallMeta {
  readonly model: string;
  readonly latencyMs: number;
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
}

export interface AiResult<T> {
  readonly output: T;
  readonly meta: AiCallMeta;
}

export interface Transcription {
  readonly text: string;
  readonly language: string | null;
}

export interface AiClient {
  analysePhoto(input: { readonly imageJpeg: Uint8Array; readonly uiLanguage: "ar" | "en" }): Promise<AiResult<VisionAnalysis>>;
  verifyCleanup(input: {
    readonly beforeJpeg: Uint8Array;
    readonly afterJpeg: Uint8Array;
    readonly spotWasteTypes: readonly string[];
  }): Promise<AiResult<VerifyAnalysis>>;
  transcribe(input: { readonly audio: Uint8Array; readonly mimeType: string }): Promise<AiResult<Transcription>>;
  extractVoiceSlots(input: { readonly transcript: string }): Promise<AiResult<VoiceSlots>>;
  /** factsJson: enums, counts and distances only (no free text from people, no coordinates). */
  writeMissionBriefing(input: { readonly factsJson: string; readonly maxOutputTokens: number }): Promise<AiResult<MissionBriefing>>;
  /** Maps a staff question to a fixed query; the app computes the answer. */
  parseAskQuestion(input: { readonly question: string; readonly maxOutputTokens: number }): Promise<AiResult<AskQuery>>;
  /** factsJson: counts, shares and enums for one hotspot only (no coordinates, ids or reporter text). */
  draftPrevention(input: { readonly factsJson: string; readonly maxOutputTokens: number }): Promise<AiResult<PreventionDraft>>;
  /** factsJson: one spot's enums and counts, plus workers as W1..W8 with load counts only. */
  suggestAssignee(input: { readonly factsJson: string; readonly maxOutputTokens: number }): Promise<AiResult<AssignHint>>;
}

export type AiErrorCode = "not_configured" | "provider_error" | "invalid_output" | "refused";

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    message: string,
    options?: { readonly cause?: unknown },
  ) {
    super(message, options);
    this.name = "AiError";
  }
}

export interface OpenAiClientConfig {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly visionModel: string;
  readonly textModel: string;
  readonly transcribeModel: string;
  /** For reasoning models only; omitted from requests when null (other providers reject it). */
  readonly reasoningEffort: "minimal" | "low" | "medium" | "high" | null;
}

const TIMEOUT_MS = 30_000;
const MAX_RETRIES = 1;

function jpegDataUrl(bytes: Uint8Array): string {
  return `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
}

type ChatMessages = OpenAI.Chat.Completions.ChatCompletionMessageParam[];

export function createOpenAiClient(config: OpenAiClientConfig): AiClient {
  const openai = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseUrl,
    timeout: TIMEOUT_MS,
    maxRetries: MAX_RETRIES,
  });

  async function structuredCall<S extends z.ZodType>(
    model: string,
    schemaName: string,
    jsonSchema: Readonly<Record<string, unknown>>,
    zodSchema: S,
    messages: ChatMessages,
    // Budgeted calls cap billed output (reasoning included) and do not retry, so the budget
    // reservation is a true worst case (security audit 2026-12-09).
    maxCompletionTokens?: number,
  ): Promise<AiResult<z.output<S>>> {
    const started = Date.now();
    let completion: OpenAI.Chat.Completions.ChatCompletion;
    try {
      completion = await openai.chat.completions.create({
        model,
        messages,
        ...(config.reasoningEffort ? { reasoning_effort: config.reasoningEffort } : {}),
        ...(maxCompletionTokens ? { max_completion_tokens: maxCompletionTokens } : {}),
        response_format: {
          type: "json_schema",
          json_schema: { name: schemaName, strict: true, schema: { ...jsonSchema } },
        },
      }, maxCompletionTokens ? { maxRetries: 0 } : undefined);
    } catch (error) {
      throw new AiError("provider_error", `AI request failed for ${schemaName}`, { cause: error });
    }
    const latencyMs = Date.now() - started;
    const message = completion.choices[0]?.message;
    if (message?.refusal) {
      throw new AiError("refused", `Model refused ${schemaName}`);
    }
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(message?.content ?? "");
    } catch (error) {
      throw new AiError("invalid_output", `Model returned non-JSON for ${schemaName}`, { cause: error });
    }
    const validated = zodSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AiError("invalid_output", `Model output failed validation for ${schemaName}`, { cause: validated.error });
    }
    return {
      output: validated.data,
      meta: {
        model: completion.model ?? model,
        latencyMs,
        inputTokens: completion.usage?.prompt_tokens ?? null,
        outputTokens: completion.usage?.completion_tokens ?? null,
      },
    };
  }

  return {
    analysePhoto: ({ imageJpeg, uiLanguage }) =>
      structuredCall(config.visionModel, "waste_analysis", VISION_JSON_SCHEMA, visionAnalysisSchema, [
        { role: "system", content: VISION_SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: visionUserText(uiLanguage) },
            { type: "image_url", image_url: { url: jpegDataUrl(imageJpeg), detail: "high" } },
          ],
        },
      ]),

    verifyCleanup: ({ beforeJpeg, afterJpeg, spotWasteTypes }) =>
      structuredCall(config.visionModel, "cleanup_check", VERIFY_JSON_SCHEMA, verifyAnalysisSchema, [
        { role: "system", content: VERIFY_SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: verifyUserText(spotWasteTypes) },
            { type: "image_url", image_url: { url: jpegDataUrl(beforeJpeg), detail: "high" } },
            { type: "image_url", image_url: { url: jpegDataUrl(afterJpeg), detail: "high" } },
          ],
        },
      ]),

    extractVoiceSlots: ({ transcript }) =>
      structuredCall(config.textModel, "voice_slots", VOICE_SLOTS_JSON_SCHEMA, voiceSlotsSchema, [
        { role: "system", content: VOICE_SLOTS_SYSTEM_PROMPT },
        { role: "user", content: voiceSlotsUserText(transcript) },
      ]),

    writeMissionBriefing: ({ factsJson, maxOutputTokens }) =>
      structuredCall(
        config.textModel,
        "mission_briefing",
        MISSION_JSON_SCHEMA,
        missionBriefingSchema,
        [
          { role: "system", content: MISSION_SYSTEM_PROMPT },
          { role: "user", content: missionUserText(factsJson) },
        ],
        maxOutputTokens,
      ),

    parseAskQuestion: ({ question, maxOutputTokens }) =>
      structuredCall(
        config.textModel,
        "ask_query",
        ASK_JSON_SCHEMA,
        askQuerySchema,
        [
          { role: "system", content: ASK_SYSTEM_PROMPT },
          { role: "user", content: askUserText(question) },
        ],
        maxOutputTokens,
      ),

    suggestAssignee: ({ factsJson, maxOutputTokens }) =>
      structuredCall(
        config.textModel,
        "assign_hint",
        ASSIGN_HINT_JSON_SCHEMA,
        assignHintSchema,
        [
          { role: "system", content: ASSIGN_HINT_SYSTEM_PROMPT },
          { role: "user", content: assignHintUserText(factsJson) },
        ],
        maxOutputTokens,
      ),
    draftPrevention: ({ factsJson, maxOutputTokens }) =>
      structuredCall(
        config.textModel,
        "prevention_draft",
        PREVENTION_JSON_SCHEMA,
        preventionDraftSchema,
        [
          { role: "system", content: PREVENTION_SYSTEM_PROMPT },
          { role: "user", content: preventionUserText(factsJson) },
        ],
        maxOutputTokens,
      ),

    transcribe: async ({ audio, mimeType }) => {
      const started = Date.now();
      const extension = mimeType.includes("mp4") ? "mp4" : mimeType.includes("mpeg") ? "mp3" : "webm";
      try {
        const file = await OpenAI.toFile(Buffer.from(audio), `voice.${extension}`, { type: mimeType });
        const result = await openai.audio.transcriptions.create({
          model: config.transcribeModel,
          file,
          response_format: "json",
        });
        const language = "language" in result && typeof result.language === "string" ? result.language : null;
        return {
          output: { text: result.text, language },
          meta: { model: config.transcribeModel, latencyMs: Date.now() - started, inputTokens: null, outputTokens: null },
        };
      } catch (error) {
        throw new AiError("provider_error", "Transcription failed", { cause: error });
      }
    },
  };
}
