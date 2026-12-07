import type { AiCallMeta, AiClient } from "@/lib/ai/client";
import type { VerifyAnalysis, VisionAnalysis } from "@/lib/ai/schemas";
import { computePriority, levelRank } from "@/lib/rules/priority";
import { LIGHTING, type PriorityLevel, type WasteType } from "@/lib/rules/types";
import { EVAL_SOURCES, REAL_SOURCES, type EvalDataset, type ImageLabel, type PairLabel } from "./labels";
import { accuracy, binaryMetrics, cohensKappa, mean, multiLabelMetrics, percentile, ratio, type BinaryMetrics, type ClassMetrics } from "./metrics";

/**
 * Runs the app's own AI client (same prompts, schemas, retries) and priority rules over the
 * labelled set and computes the spec 11.3 metrics, split by source and lighting.
 */

export interface EvalDeps {
  readonly client: AiClient;
  readonly readFile: (relativePath: string) => Promise<Uint8Array>;
  /** USD per million tokens; omit when unknown (cost is then not reported). */
  readonly pricePerMTok?: { readonly input: number; readonly output: number };
  readonly onProgress?: (done: number, total: number) => void;
}

export interface ImageOutcome {
  readonly label: ImageLabel;
  readonly prediction: VisionAnalysis | null;
  readonly priority: PriorityLevel | null;
  readonly error: string | null;
  readonly meta: AiCallMeta | null;
}

export interface PairOutcome {
  readonly label: PairLabel;
  readonly prediction: VerifyAnalysis | null;
  readonly error: string | null;
  readonly meta: AiCallMeta | null;
}

export interface GroupMetrics {
  readonly images: number;
  readonly failed: number;
  readonly wastePresent: BinaryMetrics;
  readonly wasteTypes: { readonly perClass: Readonly<Record<string, ClassMetrics>>; readonly macroF1: number | null };
  readonly amountAccuracy: number | null;
  readonly urgentRecall: number | null;
  readonly urgentItems: number;
  readonly implausibleFlagged: number | null;
  readonly implausibleItems: number;
}

export interface EvalResults {
  readonly overall: GroupMetrics;
  readonly real: GroupMetrics;
  readonly bySource: Readonly<Record<string, GroupMetrics>>;
  readonly byLighting: Readonly<Record<string, GroupMetrics>>;
  readonly pairs: { readonly n: number; readonly failed: number; readonly verdictAccuracy: number | null; readonly sameLocationAccuracy: number | null };
  readonly agreement: {
    readonly n: number;
    readonly wastePresent: { readonly agreement: number | null; readonly kappa: number | null };
    readonly mainType: { readonly agreement: number | null; readonly kappa: number | null };
  };
  readonly latencyMs: { readonly calls: number; readonly mean: number | null; readonly p95: number | null };
  readonly tokens: { readonly input: number; readonly output: number };
  readonly costUsd: number | null;
  readonly models: readonly string[];
}

const URGENT_LEVEL_RANK = levelRank("high");

const MAX_ERROR_CHARS = 200;

/** Short error text for results.json (committed): no causes, stacks or headers. */
function errorText(error: unknown): string {
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return text.slice(0, MAX_ERROR_CHARS);
}

/** The main waste type for agreement: the first labelled type, or null when there is none. */
function mainType(types: readonly WasteType[]): WasteType | null {
  return types[0] ?? null;
}

export function groupMetrics(outcomes: readonly ImageOutcome[]): GroupMetrics {
  const scored = outcomes.filter((outcome) => outcome.prediction !== null);
  const withWaste = scored.filter((outcome) => outcome.label.waste_present);
  const urgent = scored.filter((outcome) => levelRank(outcome.label.expected_min_priority) >= URGENT_LEVEL_RANK);
  const implausible = scored.filter((outcome) => outcome.label.plausibility !== "ok");
  return {
    images: outcomes.length,
    failed: outcomes.length - scored.length,
    wastePresent: binaryMetrics(scored.map((outcome) => ({ expected: outcome.label.waste_present, predicted: outcome.prediction!.waste_present }))),
    wasteTypes: multiLabelMetrics(withWaste.map((outcome) => ({ expected: outcome.label.waste_types, predicted: outcome.prediction!.waste_types }))),
    amountAccuracy: accuracy(withWaste.map((outcome) => ({ expected: outcome.label.amount, predicted: outcome.prediction!.amount }))),
    urgentRecall: ratio(urgent.filter((outcome) => outcome.priority !== null && levelRank(outcome.priority) >= URGENT_LEVEL_RANK).length, urgent.length),
    urgentItems: urgent.length,
    implausibleFlagged: ratio(implausible.filter((outcome) => outcome.prediction!.plausibility !== "ok").length, implausible.length),
    implausibleItems: implausible.length,
  };
}

async function evaluateImage(label: ImageLabel, deps: EvalDeps): Promise<ImageOutcome> {
  try {
    const result = await deps.client.analysePhoto({ imageJpeg: await deps.readFile(label.file), uiLanguage: "en" });
    const prediction = result.output;
    const priority = computePriority({
      wastePresent: prediction.waste_present,
      plausibility: prediction.plausibility,
      wasteTypes: prediction.waste_types,
      amount: prediction.amount,
      animalRisk: prediction.animal_risk,
      scene: prediction.scene,
      animalsNearby: null,
      reportCount: 1,
    });
    return { label, prediction, priority: priority.level, error: null, meta: result.meta };
  } catch (error) {
    return { label, prediction: null, priority: null, error: errorText(error), meta: null };
  }
}

async function evaluatePair(label: PairLabel, deps: EvalDeps): Promise<PairOutcome> {
  try {
    const [beforeJpeg, afterJpeg] = await Promise.all([deps.readFile(label.before), deps.readFile(label.after)]);
    const result = await deps.client.verifyCleanup({ beforeJpeg, afterJpeg, spotWasteTypes: label.spot_waste_types });
    return { label, prediction: result.output, error: null, meta: result.meta };
  } catch (error) {
    return { label, prediction: null, error: errorText(error), meta: null };
  }
}

/** Runs sequentially: gentle on rate limits, and latency figures are not skewed by queuing. */
export async function runEval(dataset: EvalDataset, deps: EvalDeps): Promise<{ readonly results: EvalResults; readonly images: readonly ImageOutcome[]; readonly pairs: readonly PairOutcome[] }> {
  const total = dataset.images.length + dataset.pairs.length;
  const images: ImageOutcome[] = [];
  const pairs: PairOutcome[] = [];
  for (const label of dataset.images) {
    images.push(await evaluateImage(label, deps));
    deps.onProgress?.(images.length, total);
  }
  for (const label of dataset.pairs) {
    pairs.push(await evaluatePair(label, deps));
    deps.onProgress?.(images.length + pairs.length, total);
  }
  return { results: summarise(images, pairs, deps.pricePerMTok), images, pairs };
}

export function summarise(images: readonly ImageOutcome[], pairs: readonly PairOutcome[], price?: EvalDeps["pricePerMTok"]): EvalResults {
  const metas = [...images, ...pairs].flatMap((outcome) => (outcome.meta ? [outcome.meta] : []));
  const latencies = metas.map((meta) => meta.latencyMs);
  const inputTokens = metas.reduce((sum, meta) => sum + (meta.inputTokens ?? 0), 0);
  const outputTokens = metas.reduce((sum, meta) => sum + (meta.outputTokens ?? 0), 0);
  const scoredPairs = pairs.filter((pair) => pair.prediction !== null);
  const doubleLabelled = images.filter((outcome) => outcome.label.second_label !== undefined);

  return {
    overall: groupMetrics(images),
    real: groupMetrics(images.filter((outcome) => REAL_SOURCES.includes(outcome.label.source))),
    bySource: Object.fromEntries(EVAL_SOURCES.map((source) => [source, groupMetrics(images.filter((outcome) => outcome.label.source === source))])),
    byLighting: Object.fromEntries(LIGHTING.map((lighting) => [lighting, groupMetrics(images.filter((outcome) => outcome.label.lighting === lighting))])),
    pairs: {
      n: pairs.length,
      failed: pairs.length - scoredPairs.length,
      verdictAccuracy: accuracy(scoredPairs.map((pair) => ({ expected: pair.label.expected_verdict, predicted: pair.prediction!.verdict }))),
      sameLocationAccuracy: accuracy(scoredPairs.map((pair) => ({ expected: pair.label.same_location, predicted: pair.prediction!.same_location_likely }))),
    },
    agreement: {
      n: doubleLabelled.length,
      wastePresent: cohensKappa(doubleLabelled.map((outcome) => ({ a: outcome.label.waste_present, b: outcome.label.second_label!.waste_present }))),
      mainType: cohensKappa(doubleLabelled.map((outcome) => ({ a: mainType(outcome.label.waste_types), b: outcome.label.second_label!.main_type }))),
    },
    latencyMs: { calls: latencies.length, mean: mean(latencies), p95: percentile(latencies, 95) },
    tokens: { input: inputTokens, output: outputTokens },
    costUsd: price ? (inputTokens * price.input + outputTokens * price.output) / 1_000_000 : null,
    models: [...new Set(metas.map((meta) => meta.model))].sort(),
  };
}
