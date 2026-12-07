/**
 * Offline evaluation (spec 11.3). Runs the app's exact prompts, schemas and priority rules
 * over eval/labels.json and writes eval/results.md and eval/results.json.
 *
 *   npm run eval                 # real model: needs AI_API_KEY and AI_VISION_MODEL (.env.local)
 *   EVAL_DEMO=true npm run eval  # mock AI: proves the harness, writes results.demo.*
 *
 * Optional: EVAL_LABELS=path/to/labels.json, EVAL_LIMIT=10 (first N images, to check cost),
 * EVAL_PRICE_INPUT_PER_MTOK / EVAL_PRICE_OUTPUT_PER_MTOK (USD list prices for the cost line).
 */
import { readFile, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { createOpenAiClient, type AiClient } from "@/lib/ai/client";
import { createMockAiClient } from "@/lib/ai/mock";
import { PROMPT_VERSION } from "@/lib/ai/prompts";
import { datasetSchema } from "@/lib/eval/labels";
import { renderResultsMarkdown } from "@/lib/eval/report";
import { runEval } from "@/lib/eval/run";

const EVAL_DIR = path.resolve(import.meta.dirname);

const envSchema = z.object({
  EVAL_DEMO: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  EVAL_LABELS: z.string().default(path.join(EVAL_DIR, "labels.json")),
  EVAL_LIMIT: z.coerce.number().int().positive().optional(),
  EVAL_PRICE_INPUT_PER_MTOK: z.coerce.number().nonnegative().optional(),
  EVAL_PRICE_OUTPUT_PER_MTOK: z.coerce.number().nonnegative().optional(),
  AI_BASE_URL: z.url().default("https://api.openai.com/v1"),
  AI_API_KEY: z.string().default(""),
  AI_VISION_MODEL: z.string().default(""),
  AI_TEXT_MODEL: z.string().default(""),
  AI_TRANSCRIBE_MODEL: z.string().default(""),
  AI_REASONING_EFFORT: z.enum(["", "minimal", "low", "medium", "high"]).default(""),
});

function makeClient(env: z.infer<typeof envSchema>): AiClient {
  if (env.EVAL_DEMO) {
    return createMockAiClient();
  }
  if (!env.AI_API_KEY || !env.AI_VISION_MODEL) {
    throw new Error("Set AI_API_KEY and AI_VISION_MODEL (e.g. in .env.local), or run with EVAL_DEMO=true");
  }
  return createOpenAiClient({
    baseUrl: env.AI_BASE_URL,
    apiKey: env.AI_API_KEY,
    visionModel: env.AI_VISION_MODEL,
    textModel: env.AI_TEXT_MODEL,
    transcribeModel: env.AI_TRANSCRIBE_MODEL,
    reasoningEffort: env.AI_REASONING_EFFORT === "" ? null : env.AI_REASONING_EFFORT,
  });
}

/** Reads a dataset file, refusing anything outside eval/ (labels are data, not trusted paths). */
async function readEvalFile(relativePath: string): Promise<Uint8Array> {
  // Resolve symlinks too: a link inside eval/ must not send an outside file to the AI provider.
  const [root, resolved] = await Promise.all([realpath(EVAL_DIR), realpath(path.resolve(EVAL_DIR, relativePath))]);
  if (!resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error(`Path escapes eval/: ${relativePath}`);
  }
  return new Uint8Array(await readFile(resolved));
}

/** Defence in depth: results are committed, so the key must never appear in them. */
function redactSecret(text: string, secret: string): string {
  return secret.length >= 8 ? text.replaceAll(secret, "[redacted]") : text;
}

async function main(): Promise<void> {
  const env = envSchema.parse(process.env);
  const dataset = datasetSchema.parse(JSON.parse(await readFile(env.EVAL_LABELS, "utf8")));
  const limited = env.EVAL_LIMIT ? { images: dataset.images.slice(0, env.EVAL_LIMIT), pairs: dataset.pairs.slice(0, env.EVAL_LIMIT) } : dataset;
  if (limited.images.length + limited.pairs.length === 0) {
    console.log("eval/labels.json has no images or pairs yet; see eval/README.md to add some.");
    return;
  }

  const price =
    env.EVAL_PRICE_INPUT_PER_MTOK !== undefined && env.EVAL_PRICE_OUTPUT_PER_MTOK !== undefined
      ? { input: env.EVAL_PRICE_INPUT_PER_MTOK, output: env.EVAL_PRICE_OUTPUT_PER_MTOK }
      : undefined;
  const { results, images, pairs } = await runEval(limited, {
    client: makeClient(env),
    readFile: readEvalFile,
    pricePerMTok: price,
    onProgress: (done, total) => process.stdout.write(`\r${done}/${total}`),
  });
  process.stdout.write("\n");

  const date = new Date().toISOString();
  const suffix = env.EVAL_DEMO ? ".demo" : "";
  const failures = [...images, ...pairs].filter((outcome) => outcome.error !== null);
  const markdown = renderResultsMarkdown(results, { date, promptVersion: PROMPT_VERSION, isDemo: env.EVAL_DEMO });
  await writeFile(path.join(EVAL_DIR, `results${suffix}.md`), redactSecret(markdown, env.AI_API_KEY));
  await writeFile(
    path.join(EVAL_DIR, `results${suffix}.json`),
    redactSecret(`${JSON.stringify(
      {
        date,
        promptVersion: PROMPT_VERSION,
        isDemo: env.EVAL_DEMO,
        results,
        images: images.map(({ label, prediction, priority, error }) => ({ file: label.file, source: label.source, prediction, priority, error })),
        pairs: pairs.map(({ label, prediction, error }) => ({ pair_id: label.pair_id, prediction, error })),
      },
      null,
      2,
    )}\n`, env.AI_API_KEY),
  );
  console.log(`Wrote eval/results${suffix}.md and .json (${failures.length} failed calls).`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
