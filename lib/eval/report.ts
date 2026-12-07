import type { EvalResults, GroupMetrics } from "./run";

/** Renders `eval/results.md` (spec 11.3): date, models, prompt version, metrics by group. */

export interface ReportMeta {
  readonly date: string;
  readonly promptVersion: string;
  readonly isDemo: boolean;
}

const NONE = "n/a";

function pct(value: number | null): string {
  return value === null ? NONE : `${(value * 100).toFixed(1)} %`;
}

function num(value: number | null, digits = 0): string {
  return value === null ? NONE : value.toFixed(digits);
}

function groupRow(name: string, group: GroupMetrics): string {
  const cells = [
    name,
    String(group.images),
    String(group.failed),
    pct(group.wastePresent.accuracy),
    pct(group.wastePresent.precision),
    pct(group.wastePresent.recall),
    num(group.wasteTypes.macroF1, 2),
    pct(group.amountAccuracy),
    `${pct(group.urgentRecall)} (${group.urgentItems})`,
    `${pct(group.implausibleFlagged)} (${group.implausibleItems})`,
  ];
  return `| ${cells.join(" | ")} |`;
}

const GROUP_HEADER = [
  "| Group | Images | Failed | Waste present: accuracy | precision | recall | Types macro F1 | Amount accuracy | Urgent recall (n) | Implausible flagged (n) |",
  "|---|---|---|---|---|---|---|---|---|---|",
];

function agreementLines(results: EvalResults): string[] {
  const { agreement } = results;
  if (agreement.n === 0) {
    return ["- No second labels yet. Spec 11.3 asks for 30 images labelled independently by a second person."];
  }
  return [
    `- Images: ${agreement.n}`,
    `- Waste present: ${pct(agreement.wastePresent.agreement)} agreement, kappa ${num(agreement.wastePresent.kappa, 2)}`,
    `- Main waste type: ${pct(agreement.mainType.agreement)} agreement, kappa ${num(agreement.mainType.kappa, 2)}`,
  ];
}

export function renderResultsMarkdown(results: EvalResults, meta: ReportMeta): string {
  const cost =
    results.costUsd === null
      ? "not computed (set EVAL_PRICE_INPUT_PER_MTOK and EVAL_PRICE_OUTPUT_PER_MTOK)"
      : `$${results.costUsd.toFixed(4)}`;
  const lines: string[] = [
    "# Evaluation results",
    "",
    meta.isDemo
      ? "> **Demo run with the mock AI.** These numbers only prove the harness works; they say nothing about the real model."
      : "> Headline numbers use **real photos only** (public + own). Generated images are reported separately.",
    "",
    `- Date: ${meta.date}`,
    `- Models: ${results.models.length > 0 ? results.models.join(", ") : NONE}`,
    `- Prompt version: ${meta.promptVersion}`,
    "",
    "## Photo analysis",
    "",
    ...GROUP_HEADER,
    groupRow("**Real (headline)**", results.real),
    ...Object.entries(results.bySource).map(([source, group]) => groupRow(`Source: ${source}`, group)),
    ...Object.entries(results.byLighting).map(([lighting, group]) => groupRow(`Lighting: ${lighting}`, group)),
    groupRow("All", results.overall),
    "",
    "## Waste types (all images)",
    "",
    "| Type | Support | Precision | Recall | F1 |",
    "|---|---|---|---|---|",
    ...Object.entries(results.overall.wasteTypes.perClass).map(
      ([type, metrics]) => `| ${type} | ${metrics.support} | ${pct(metrics.precision)} | ${pct(metrics.recall)} | ${num(metrics.f1, 2)} |`,
    ),
    "",
    "## Before/after check",
    "",
    `- Pairs: ${results.pairs.n} (failed: ${results.pairs.failed})`,
    `- Verdict accuracy: ${pct(results.pairs.verdictAccuracy)}`,
    `- Same-location accuracy: ${pct(results.pairs.sameLocationAccuracy)}`,
    "",
    "## Label agreement (second labeller)",
    "",
    ...agreementLines(results),
    "",
    "## Latency and cost",
    "",
    `- AI calls: ${results.latencyMs.calls}; mean ${num(results.latencyMs.mean)} ms; p95 ${num(results.latencyMs.p95)} ms`,
    `- Tokens: ${results.tokens.input} in, ${results.tokens.output} out`,
    `- Cost: ${cost}`,
    "",
  ];
  return lines.join("\n");
}
