import { backEndDti, housingPayment, monthlyPrincipalAndInterest, mortgageGate } from './mortgage';

describe('monthlyPrincipalAndInterest (FR-MTG-1)', () => {
  it('T6: $190,000 at 6.5% for 30 years ≈ $1,201', () => {
    const pi = monthlyPrincipalAndInterest(190_000, 0.065, 360);
    expect(Math.round(pi)).toBe(1_201);
    expect(pi).toBeCloseTo(1_200.93, 2);
  });

  it('defaults to a 30-year term', () => {
    expect(monthlyPrincipalAndInterest(190_000, 0.065)).toBeCloseTo(1_200.93, 2);
  });

  it('handles a 0% rate and a zero loan', () => {
    expect(monthlyPrincipalAndInterest(36_000, 0, 360)).toBe(100);
    expect(monthlyPrincipalAndInterest(0, 0.065)).toBe(0);
  });
});

describe('housingPayment (FR-MTG-2)', () => {
  it('adds property tax and insurance to P&I', () => {
    const p = housingPayment({
      homePrice: 200_000,
      downPaymentPct: 0.05,
      annualMortgageRate: 0.065,
      propertyTaxRate: 0.018,
      annualInsurance: 2_400,
    });
    expect(p.loanAmount).toBe(190_000);
    expect(p.propertyTax).toBeCloseTo(300);
    expect(p.insurance).toBe(200);
    expect(p.total).toBeCloseTo(1_200.93 + 500, 2);
  });
});

describe('back-end DTI gate (FR-MTG-3, FR-MTG-4)', () => {
  it('T4: (1,300 + 300) / 4,000 = 40% → PASS at 43%', () => {
    const dti = backEndDti(1_300, 300, 4_000);
    expect(dti).toBeCloseTo(0.4);
    expect(mortgageGate(dti, 0.43).passes).toBe(true);
  });

  it('T5: (1,500 + 300) / 4,000 = 45% → FAIL at 43%', () => {
    const dti = backEndDti(1_500, 300, 4_000);
    expect(dti).toBeCloseTo(0.45);
    expect(mortgageGate(dti, 0.43)).toEqual({ dti, dtiLimit: 0.43, passes: false });
  });

  it('passes when DTI equals the limit exactly', () => {
    expect(mortgageGate(backEndDti(1_420, 300, 4_000), 0.43).passes).toBe(true);
  });

  it('returns infinite DTI for zero income', () => {
    expect(backEndDti(1_000, 0, 0)).toBe(Number.POSITIVE_INFINITY);
  });
});
