import { AffordabilityInput, runAffordability } from './affordability';
import { TAX_RULES_2026_TX } from './test-fixtures';

const T1_INPUT: AffordabilityInput = {
  income: { kind: 'salaried', annualSalary: 60_000 },
  taxRules: TAX_RULES_2026_TX,
  netMonthlyOverride: 3_000,
  expenses: { housing: 1_200, utilities: 200, food: 400, transportation: 250, healthcare: 150 },
  misc: { kind: 'none' },
  monthlyNonHousingDebt: 300,
  currentSavings: 0,
  emergencyFundMonths: 1,
  homePrice: 200_000,
  downPaymentPct: 0.05,
  closingCostPct: 0.03,
  annualAppreciation: 0,
  annualMortgageRate: 0.065,
  propertyTaxRate: 0.018,
  annualInsurance: 2_400,
  dtiLimit: 0.43,
};

describe('runAffordability', () => {
  it('T1 end to end: surplus $500, 37 months, both gates evaluated', () => {
    const r = runAffordability(T1_INPUT);
    if (!r.ok) throw new Error('expected ok');
    expect(r.surplus).toBe(500);
    expect(r.debt).toBe(300);
    expect(r.timeline.monthsToTarget).toBe(37);
    expect(r.mortgageEvaluatedAt).toBe('target-month');
    // (1,700.93 + 300) / 5,000 ≈ 40.0% → passes
    expect(r.mortgage.dti).toBeCloseTo(2_000.93 / 5_000, 6);
    expect(r.classification).toBe('achievable-path');
  });

  it('T2 / spec 5.8: an override below expenses is structurally impossible', () => {
    const r = runAffordability({
      ...T1_INPUT,
      netMonthlyOverride: 2_500,
      expenses: { ...T1_INPUT.expenses, housing: 1_300 },
    });
    if (!r.ok) throw new Error('expected ok');
    expect(r.surplus).toBe(-100);
    expect(r.timeline.status).toBe('structurally-impossible');
    expect(r.classification).toBe('income-gap');
    expect(r.mortgageEvaluatedAt).toBe('today');
  });

  it('uses estimated net income when there is no override (T8)', () => {
    const r = runAffordability({ ...T1_INPUT, income: { kind: 'salaried', annualSalary: 45_000 }, netMonthlyOverride: undefined });
    if (!r.ok) throw new Error('expected ok');
    expect(r.net!.state).toBe(0);
    expect(r.netMonthly).toBeCloseTo(38_337.5 / 12, 9);
  });

  it('evaluates the mortgage at the appreciated price when the target is met', () => {
    const r = runAffordability({ ...T1_INPUT, annualAppreciation: 0.03 });
    if (!r.ok) throw new Error('expected ok');
    expect(r.housing.loanAmount).toBeCloseTo(r.timeline.finalHomePrice * 0.95, 6);
    expect(r.timeline.finalHomePrice).toBeGreaterThan(200_000);
  });

  it('applies the misc allocation to the surplus', () => {
    const r = runAffordability({ ...T1_INPUT, misc: { kind: 'percentOfNet', percent: 0.1 } });
    if (!r.ok) throw new Error('expected ok');
    expect(r.surplus).toBeCloseTo(200);
  });

  it('T11 / spec 5.8: invalid or zero income blocks the calculation', () => {
    expect(runAffordability({ ...T1_INPUT, income: { kind: 'salaried', annualSalary: 0 } })).toEqual({
      ok: false,
      errors: [{ field: 'income', message: 'Enter an income above $0 so we can calculate your results.' }],
    });
  });

  it('works without tax rules when net income is overridden', () => {
    const r = runAffordability({ ...T1_INPUT, taxRules: undefined });
    if (!r.ok) throw new Error('expected ok');
    expect(r.net).toBeNull();
    expect(r.surplus).toBe(500);
  });

  it('asks for take-home pay when tax rules are missing and there is no override', () => {
    const r = runAffordability({ ...T1_INPUT, taxRules: undefined, netMonthlyOverride: undefined });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map(e => e.field)).toEqual(['taxRules']);
  });

  it('rejects a negative take-home override', () => {
    const r = runAffordability({ ...T1_INPUT, netMonthlyOverride: -1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0].message).toBe("Take-home pay can't be negative.");
  });
});
