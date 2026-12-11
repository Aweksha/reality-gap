import { trailingAnnualizedAppreciation, ValuePoint } from './appreciation';

function monthly(values: number[]): ValuePoint[] {
  return values.map((value, i) => ({ date: `m${i}`, value }));
}

describe('trailingAnnualizedAppreciation (FR-HSG-4)', () => {
  it('annualizes the change over the last 60 months', () => {
    // 100,000 → 161,051 over 5 years is exactly 10% a year.
    const values = Array.from({ length: 61 }, (_, i) => (i === 0 ? 100_000 : i === 60 ? 161_051 : 120_000));
    expect(trailingAnnualizedAppreciation(monthly(values))).toBeCloseTo(0.1, 10);
  });

  it('uses only the trailing window when there is extra history', () => {
    const values = [1, ...Array.from({ length: 61 }, (_, i) => (i === 0 ? 200_000 : 200_000))];
    expect(trailingAnnualizedAppreciation(monthly(values))).toBe(0);
  });

  it('can be negative', () => {
    const values = Array.from({ length: 61 }, (_, i) => (i === 0 ? 200_000 : 180_000));
    expect(trailingAnnualizedAppreciation(monthly(values))!).toBeLessThan(0);
  });

  it('returns null without enough history or with bad values', () => {
    expect(trailingAnnualizedAppreciation(monthly(Array(60).fill(1)))).toBeNull();
    expect(trailingAnnualizedAppreciation(monthly(Array(61).fill(0)))).toBeNull();
    expect(trailingAnnualizedAppreciation(monthly(Array(61).fill(1)), 0)).toBeNull();
  });

  it('takes the window length as an input', () => {
    const values = Array.from({ length: 13 }, (_, i) => (i === 0 ? 100 : 105));
    expect(trailingAnnualizedAppreciation(monthly(values), 1)).toBeCloseTo(0.05, 10);
  });
});
