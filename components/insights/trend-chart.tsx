"use client";

/** One day of the trend: two counts side by side. */
export interface TrendDay {
  readonly key: string;
  readonly label: string;
  readonly first: number;
  readonly second: number;
}

/**
 * Paired daily columns (for example reports and clean-ups) on one axis, with a legend.
 * Visual only: the same numbers are listed for screen readers.
 */
export function TrendChart({
  days,
  firstLabel,
  secondLabel,
  formatValue,
  labelEvery = 2,
}: {
  readonly days: readonly TrendDay[];
  readonly firstLabel: string;
  readonly secondLabel: string;
  readonly formatValue: (value: number) => string;
  readonly labelEvery?: number;
}) {
  const max = Math.max(1, ...days.flatMap((day) => [day.first, day.second]));
  const height = (value: number) => (value === 0 ? 0 : `max(4px, ${(value / max) * 100}%)`);
  return (
    <div className="flex flex-col gap-2">
      <ul aria-hidden="true" className="flex flex-wrap gap-4 text-sm font-semibold">
        <li className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm bg-ink" />
          {firstLabel}
        </li>
        <li className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm bg-leaf" />
          {secondLabel}
        </li>
      </ul>
      {/* Time runs left to right in both languages. */}
      <div dir="ltr" aria-hidden="true" className="flex h-40 items-end gap-1 border-b-2 border-ink/30">
        {days.map((day) => (
          <div
            key={day.key}
            className="flex h-full flex-1 items-end justify-center gap-0.5"
            title={`${day.label}: ${firstLabel} ${formatValue(day.first)}, ${secondLabel} ${formatValue(day.second)}`}
          >
            <div className="w-1/2 max-w-3 rounded-t bg-ink" style={{ height: height(day.first) }} />
            <div className="w-1/2 max-w-3 rounded-t bg-leaf" style={{ height: height(day.second) }} />
          </div>
        ))}
      </div>
      <div dir="ltr" aria-hidden="true" className="relative h-5 text-xs">
        {days.map((day, index) =>
          (days.length - 1 - index) % labelEvery === 0 ? (
            <span key={day.key} className="absolute top-0 -translate-x-1/2 whitespace-nowrap" style={{ left: `${((index + 0.5) / days.length) * 100}%` }}>
              {day.label}
            </span>
          ) : null,
        )}
      </div>
      <ul className="sr-only">
        {days.map((day) => (
          <li key={day.key}>
            {day.label}: {firstLabel} {formatValue(day.first)}, {secondLabel} {formatValue(day.second)}
          </li>
        ))}
      </ul>
    </div>
  );
}
