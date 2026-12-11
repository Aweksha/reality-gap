/** Default appreciation from a market's value history (FR-HSG-4). */

export interface ValuePoint {
  /** ISO date of the monthly observation. */
  date: string;
  value: number;
}

/**
 * Trailing annualized rate: (latest / value N years earlier)^(1/N) − 1.
 * Uses the observation exactly 12·N months before the latest one, so the
 * history must be monthly, oldest first, with at least 12·N + 1 points.
 * Returns null when there isn't enough history.
 */
export function trailingAnnualizedAppreciation(history: ValuePoint[], years = 5): number | null {
  const months = Math.round(12 * years);
  if (years <= 0 || history.length < months + 1) return null;
  const latest = history[history.length - 1].value;
  const start = history[history.length - 1 - months].value;
  if (start <= 0 || latest <= 0) return null;
  return Math.pow(latest / start, 1 / years) - 1;
}
