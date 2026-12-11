import { miscAmount, monthlySurplus, totalEssentials } from './budget';

describe('budget (FR-EXP, spec 5.2)', () => {
  it('totals the five essential categories', () => {
    expect(
      totalEssentials({ housing: 1_200, utilities: 200, food: 400, transportation: 250, healthcare: 150 }),
    ).toBe(2_200);
  });

  it('computes misc as none, a percent of net, or a fixed amount', () => {
    expect(miscAmount({ kind: 'none' }, 3_000)).toBe(0);
    expect(miscAmount({ kind: 'percentOfNet', percent: 0.05 }, 3_000)).toBeCloseTo(150);
    expect(miscAmount({ kind: 'fixed', amount: 75 }, 3_000)).toBe(75);
  });

  it('T1: surplus = 3,000 − 2,200 − 300 − 0 = 500', () => {
    expect(monthlySurplus(3_000, 2_200, 300, 0)).toBe(500);
  });

  it('T2: surplus = 2,500 − 2,300 − 300 = −100', () => {
    expect(monthlySurplus(2_500, 2_300, 300, 0)).toBe(-100);
  });
});
