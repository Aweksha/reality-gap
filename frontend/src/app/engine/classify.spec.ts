import { classifyGap } from './classify';
import { simulateTimeline, TimelineInput } from './timeline';

const base: TimelineInput = {
  monthlySurplus: 500,
  currentSavings: 0,
  emergencyFundTarget: 0,
  homePrice: 200_000,
  downPaymentPct: 0.05,
  closingCostPct: 0.03,
  annualAppreciation: 0,
};

describe('classifyGap (spec 5.7)', () => {
  it('Achievable Path when both gates pass', () => {
    expect(classifyGap(500, simulateTimeline(base), true)).toBe('achievable-path');
  });

  it('T5: Mortgage Qualification Gap when savings pass and mortgage fails', () => {
    expect(classifyGap(500, simulateTimeline(base), false)).toBe('mortgage-qualification-gap');
  });

  it('T2: Income Gap when surplus is 0 or less', () => {
    expect(classifyGap(-100, simulateTimeline({ ...base, monthlySurplus: -100 }), true)).toBe('income-gap');
  });

  it('T3: Housing Market Gap when the target outgrows savings', () => {
    const t = simulateTimeline({ ...base, monthlySurplus: 50, annualAppreciation: 0.05 });
    expect(classifyGap(50, t, true)).toBe('housing-market-gap');
  });

  it('Income Gap when savings are too slow but the gap is still closing', () => {
    expect(classifyGap(40, simulateTimeline({ ...base, monthlySurplus: 40 }), true)).toBe('income-gap');
  });

  it('T7: already reached still uses the mortgage gate', () => {
    const t = simulateTimeline({ ...base, currentSavings: 20_000 });
    expect(classifyGap(500, t, false)).toBe('mortgage-qualification-gap');
  });
});
