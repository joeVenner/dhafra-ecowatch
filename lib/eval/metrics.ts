/** Pure evaluation metrics (spec 11.3). Every ratio is null when its denominator is 0. */

export function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator;
}

export interface BinaryMetrics {
  readonly n: number;
  readonly accuracy: number | null;
  readonly precision: number | null;
  readonly recall: number | null;
}

export function binaryMetrics(pairs: readonly { readonly expected: boolean; readonly predicted: boolean }[]): BinaryMetrics {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const { expected, predicted } of pairs) {
    if (expected && predicted) tp += 1;
    else if (!expected && predicted) fp += 1;
    else if (expected && !predicted) fn += 1;
    else tn += 1;
  }
  return { n: pairs.length, accuracy: ratio(tp + tn, pairs.length), precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn) };
}

export interface ClassMetrics {
  readonly support: number;
  readonly precision: number | null;
  readonly recall: number | null;
  readonly f1: number | null;
}

export function f1(precision: number | null, recall: number | null): number | null {
  if (precision === null || recall === null) {
    return null;
  }
  return precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
}

/**
 * Multi-label per-class precision/recall/F1 and macro F1 over classes that occur in the
 * labels or the predictions (a class never seen nor predicted says nothing).
 */
export function multiLabelMetrics<T extends string>(
  items: readonly { readonly expected: readonly T[]; readonly predicted: readonly T[] }[],
): { readonly perClass: Readonly<Record<string, ClassMetrics>>; readonly macroF1: number | null } {
  const classes = new Set<T>();
  for (const item of items) {
    item.expected.forEach((label) => classes.add(label));
    item.predicted.forEach((label) => classes.add(label));
  }
  const perClass: Record<string, ClassMetrics> = {};
  const f1s: number[] = [];
  for (const label of [...classes].sort()) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (const item of items) {
      const isExpected = item.expected.includes(label);
      const isPredicted = item.predicted.includes(label);
      if (isExpected && isPredicted) tp += 1;
      else if (isPredicted) fp += 1;
      else if (isExpected) fn += 1;
    }
    const precision = ratio(tp, tp + fp);
    const recall = ratio(tp, tp + fn);
    const score = f1(precision ?? 0, recall ?? 0);
    perClass[label] = { support: tp + fn, precision, recall, f1: score };
    f1s.push(score ?? 0);
  }
  return { perClass, macroF1: f1s.length === 0 ? null : f1s.reduce((sum, value) => sum + value, 0) / f1s.length };
}

export function accuracy<T>(pairs: readonly { readonly expected: T; readonly predicted: T }[]): number | null {
  return ratio(pairs.filter((pair) => pair.expected === pair.predicted).length, pairs.length);
}

/** Nearest-rank percentile (p in 0..100). */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1];
}

export function mean(values: readonly number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Cohen's kappa for two raters over the same items. Null for no items; 1 when both raters
 * use a single identical category throughout (agreement cannot exceed chance there).
 */
export function cohensKappa<T>(pairs: readonly { readonly a: T; readonly b: T }[]): { readonly agreement: number | null; readonly kappa: number | null } {
  const n = pairs.length;
  if (n === 0) {
    return { agreement: null, kappa: null };
  }
  const observed = pairs.filter((pair) => pair.a === pair.b).length / n;
  const countsA = new Map<T, number>();
  const countsB = new Map<T, number>();
  for (const { a, b } of pairs) {
    countsA.set(a, (countsA.get(a) ?? 0) + 1);
    countsB.set(b, (countsB.get(b) ?? 0) + 1);
  }
  let expected = 0;
  for (const [category, countA] of countsA) {
    expected += (countA / n) * ((countsB.get(category) ?? 0) / n);
  }
  if (expected === 1) {
    return { agreement: observed, kappa: 1 };
  }
  return { agreement: observed, kappa: (observed - expected) / (1 - expected) };
}
