import { federalIncomeTax, ficaTax, netIncome, progressiveTax, stateIncomeTax } from './tax';
import { TAX_RULES_2026_TX } from './test-fixtures';
import { StateTaxRule } from './types';

const { federal, fica, state } = TAX_RULES_2026_TX;

describe('progressiveTax', () => {
  const brackets = [
    { upTo: 10_000, rate: 0.1 },
    { upTo: 20_000, rate: 0.2 },
    { upTo: null, rate: 0.3 },
  ];

  it('applies each rate only to income inside its bracket', () => {
    expect(progressiveTax(5_000, brackets)).toBeCloseTo(500);
    expect(progressiveTax(15_000, brackets)).toBeCloseTo(2_000);
    expect(progressiveTax(30_000, brackets)).toBeCloseTo(6_000);
  });

  it('is zero for zero income or no brackets', () => {
    expect(progressiveTax(0, brackets)).toBe(0);
    expect(progressiveTax(50_000, [])).toBe(0);
  });
});

describe('federalIncomeTax (FR-TAX-1)', () => {
  it('T8: $45,000 in 2026 → taxable $28,900 → $3,220', () => {
    // 10% × 12,400 + 12% × (28,900 − 12,400) = 1,240 + 1,980
    expect(federalIncomeTax(45_000, federal)).toBeCloseTo(3_220, 6);
  });

  it('is zero below the standard deduction', () => {
    expect(federalIncomeTax(16_000, federal)).toBe(0);
  });
});

describe('ficaTax (FR-TAX-2)', () => {
  it('T8: $45,000 → 6.2% + 1.45% = $3,442.50', () => {
    const result = ficaTax(45_000, fica);
    expect(result.socialSecurity).toBeCloseTo(2_790, 6);
    expect(result.medicare).toBeCloseTo(652.5, 6);
    expect(result.total).toBeCloseTo(3_442.5, 6);
  });

  it('caps Social Security at the wage base', () => {
    expect(ficaTax(300_000, fica).socialSecurity).toBeCloseTo(184_500 * 0.062, 6);
  });

  it('adds 0.9% Medicare above the threshold', () => {
    expect(ficaTax(250_000, fica).medicare).toBeCloseTo(250_000 * 0.0145 + 50_000 * 0.009, 6);
  });
});

describe('stateIncomeTax (FR-TAX-3)', () => {
  it('T8: Texas has no income tax → $0, no error', () => {
    expect(stateIncomeTax(45_000, state)).toBe(0);
  });

  it('applies deduction, exemption and brackets for a taxing state', () => {
    const rule: StateTaxRule = {
      ...state,
      state: 'XX',
      hasIncomeTax: true,
      standardDeduction: 5_000,
      personalExemption: 1_000,
      brackets: [{ upTo: null, rate: 0.05 }],
    };
    expect(stateIncomeTax(45_000, rule)).toBeCloseTo(1_950, 6);
    expect(stateIncomeTax(4_000, rule)).toBe(0);
  });
});

describe('netIncome (FR-TAX-5, T8, T9)', () => {
  it('returns gross, each tax, net annual and net monthly at full precision', () => {
    const result = netIncome(45_000, TAX_RULES_2026_TX);
    expect(result.taxYear).toBe(2026);
    expect(result.state).toBe(0);
    expect(result.totalTax).toBeCloseTo(6_662.5, 6);
    expect(result.netAnnual).toBeCloseTo(38_337.5, 6);
    expect(result.netMonthly).toBeCloseTo(38_337.5 / 12, 9);
  });

  it('T9: every tax rule carries a tax year and source URL', () => {
    for (const rule of [federal, fica, state]) {
      expect(rule.taxYear).toBe(2026);
      expect(rule.source.url).toMatch(/^https:\/\//);
    }
  });
});
