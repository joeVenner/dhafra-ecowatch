"use client";

/**
 * A single-series horizontal bar chart drawn as a list: every bar carries its label and
 * value as text, so it reads without colour or hover and works in screen readers and RTL.
 */
export interface Bar {
  readonly key: string;
  readonly label: string;
  readonly value: number;
}

export function BarList({ bars, formatValue }: { readonly bars: readonly Bar[]; readonly formatValue: (value: number) => string }) {
  const max = Math.max(1, ...bars.map((bar) => bar.value));
  return (
    <ul className="flex flex-col gap-2">
      {bars.map((bar) => (
        <li key={bar.key} className="grid grid-cols-[minmax(6rem,9rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="font-semibold">{bar.label}</span>
          <span aria-hidden="true" className="h-4 rounded-e bg-ink/10">
            <span className="block h-full rounded-e bg-ink" style={{ width: `${(bar.value / max) * 100}%` }} />
          </span>
          <span className="min-w-8 text-end font-bold tabular-nums">{formatValue(bar.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Vertical columns for a time series (days, hours). Visual only: the same numbers are
 * given to screen readers as a list.
 */
export function ColumnChart({
  bars,
  formatValue,
  labelEvery = 1,
  labelFromStart = false,
}: {
  readonly bars: readonly Bar[];
  readonly formatValue: (value: number) => string;
  readonly labelEvery?: number;
  /** Label every Nth column counting from the first (hours) instead of from the newest (days). */
  readonly labelFromStart?: boolean;
}) {
  const max = Math.max(1, ...bars.map((bar) => bar.value));
  return (
    <div>
      {/* Time runs left to right in both languages; the screen-reader list follows the page direction. */}
      <div dir="ltr" aria-hidden="true" className="flex h-32 items-end gap-0.5 border-b-2 border-ink/30">
        {bars.map((bar) => (
          <div key={bar.key} className="flex h-full flex-1 flex-col justify-end" title={`${bar.label}: ${formatValue(bar.value)}`}>
            <div className="rounded-t bg-ink" style={{ height: bar.value === 0 ? 0 : `max(4px, ${(bar.value / max) * 100}%)` }} />
          </div>
        ))}
      </div>
      {/* Labels are centred under their column but may be wider than it, so they are positioned, not squeezed. */}
      <div dir="ltr" aria-hidden="true" className="relative mt-1 h-5 text-xs">
        {bars.map((bar, index) =>
          (labelFromStart ? index : bars.length - 1 - index) % labelEvery === 0 ? (
            <span
              key={bar.key}
              className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${((index + 0.5) / bars.length) * 100}%` }}
            >
              {bar.label}
            </span>
          ) : null,
        )}
      </div>
      <ul className="sr-only">
        {bars.map((bar) => (
          <li key={bar.key}>
            {bar.label}: {formatValue(bar.value)}
          </li>
        ))}
      </ul>
    </div>
  );
}
