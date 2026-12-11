import { cashTarget, emergencyFundTarget, simulateTimeline, TimelineInput } from './timeline';

const T1: TimelineInput = {
  monthlySurplus: 500,
  currentSavings: 0,
  emergencyFundTarget: 2_200,
  homePrice: 200_000,
  downPaymentPct: 0.05,
  closingCostPct: 0.03,
  annualAppreciation: 0,
};

describe('targets (spec 5.3–5.4)', () => {
  it('EF target = essentials × months', () => {
    expect(emergencyFundTarget(2_200, 3)).toBe(6_600);
  });

  it('cash target = price × down + price × closing', () => {
    expect(cashTarget(200_000, 0.05, 0.03)).toBeCloseTo(16_000);
  });
});

describe('simulateTimeline (FR-TLN)', () => {
  it('T1: baseline reaches $18,200 total in 37 months', () => {
    const r = simulateTimeline(T1);
    expect(r.status).toBe('reached');
    expect(r.monthsToTarget).toBe(37);
    expect(r.emergencyFundGap).toBe(2_200);
    expect(r.monthsToEmergencyFund).toBe(5); // 2,200 / 500 = 4.4 → month 5
    const last = r.series[r.series.length - 1];
    expect(last.emergencyFund + last.downPaymentFund).toBe(18_500);
    expect(r.finalCashTarget).toBeCloseTo(16_000);
  });

  it('T2: no surplus skips the simulation', () => {
    const r = simulateTimeline({ ...T1, monthlySurplus: -100 });
    expect(r.status).toBe('structurally-impossible');
    expect(r.monthsToTarget).toBeNull();
    expect(r.series).toHaveLength(1);
  });

  it('treats a surplus of exactly 0 as structurally impossible', () => {
    expect(simulateTimeline({ ...T1, monthlySurplus: 0 }).status).toBe('structurally-impossible');
  });

  it('T3: target outruns savings → not reachable, gap widening', () => {
    const r = simulateTimeline({ ...T1, monthlySurplus: 50, emergencyFundTarget: 0, annualAppreciation: 0.05 });
    // First month's target growth: 16,000 × 0.05 / 12 ≈ 66.67 > 50
    expect(r.series[1].cashTarget - r.series[0].cashTarget).toBeCloseTo(66.67, 2);
    expect(r.status).toBe('not-reachable');
    expect(r.gapWidening).toBe(true);
    expect(r.series).toHaveLength(361);
  });

  it('flags slow but closing savings as not reachable without a widening gap', () => {
    const r = simulateTimeline({ ...T1, monthlySurplus: 40, emergencyFundTarget: 0 });
    expect(r.status).toBe('not-reachable'); // 40 × 360 = 14,400 < 16,000
    expect(r.gapWidening).toBe(false);
  });

  it('T7: $20,000 savings with a filled EF against a $16,000 target is already reached', () => {
    const r = simulateTimeline({ ...T1, currentSavings: 20_000 + 2_200 });
    expect(r.status).toBe('already-reached');
    expect(r.monthsToTarget).toBe(0);
    expect(r.monthsToEmergencyFund).toBe(0);
  });

  it('counts existing savings toward the EF first', () => {
    const r = simulateTimeline({ ...T1, currentSavings: 1_000 });
    expect(r.emergencyFundGap).toBe(1_200);
    expect(r.series[0].emergencyFund).toBe(1_000);
    expect(r.series[0].downPaymentFund).toBe(0);
  });

  it('is already reached even with no surplus when savings cover everything', () => {
    expect(simulateTimeline({ ...T1, monthlySurplus: -50, currentSavings: 30_000 }).status).toBe('already-reached');
  });

  it('recomputes the target each month from the appreciated price (FR-TLN-2)', () => {
    const r = simulateTimeline({ ...T1, annualAppreciation: 0.06 });
    expect(r.series[1].homePrice).toBeCloseTo(201_000);
    expect(r.series[1].cashTarget).toBeCloseTo(16_080);
    expect(r.monthsToTarget!).toBeGreaterThan(37);
  });

  it('applies the monthly return parameter (0 in MVP 1)', () => {
    const withReturn = simulateTimeline({ ...T1, currentSavings: 12_200, monthlyReturnRate: 0.01 });
    const without = simulateTimeline({ ...T1, currentSavings: 12_200 });
    expect(withReturn.monthsToTarget!).toBeLessThan(without.monthsToTarget!);
  });

  it('respects a custom simulation cap', () => {
    expect(simulateTimeline({ ...T1, maxMonths: 12 }).status).toBe('not-reachable');
  });

  it('NFR-4: a full 360-month run takes under 50 ms', () => {
    const start = performance.now();
    simulateTimeline({ ...T1, monthlySurplus: 1, annualAppreciation: 0.05 });
    expect(performance.now() - start).toBeLessThan(50);
  });
});
