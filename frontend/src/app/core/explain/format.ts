/** Display formatting. The engine keeps full precision; numbers are rounded only here (spec 5.8). */

export type Format = 'currency' | 'currency-cents' | 'percent' | 'rate' | 'months' | 'number' | 'text';

const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
const pct1 = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
const pct3 = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 3 });
const num = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

export function formatMonths(months: number): string {
  if (months <= 0) return 'now';
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts: string[] = [];
  if (y) parts.push(`${y} ${y === 1 ? 'year' : 'years'}`);
  if (m) parts.push(`${m} ${m === 1 ? 'month' : 'months'}`);
  return parts.join(', ');
}

export function formatValue(value: number | string | null, format: Format): string {
  if (value === null) return '—';
  if (typeof value === 'string') return value;
  switch (format) {
    case 'currency':
      return usd0.format(value);
    case 'currency-cents':
      return usd2.format(value);
    case 'percent':
      return pct1.format(value);
    case 'rate':
      return pct3.format(value);
    case 'months':
      return formatMonths(value);
    case 'number':
    case 'text':
      return num.format(value);
  }
}
