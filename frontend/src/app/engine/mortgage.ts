/** Mortgage payment and back-end DTI gate (FR-MTG, spec 5.6). */

export const DEFAULT_TERM_MONTHS = 360;

/** Monthly principal and interest: L · i(1+i)^n / ((1+i)^n − 1). */
export function monthlyPrincipalAndInterest(
  loanAmount: number,
  annualRate: number,
  termMonths: number = DEFAULT_TERM_MONTHS,
): number {
  if (loanAmount <= 0) return 0;
  const i = annualRate / 12;
  if (i === 0) return loanAmount / termMonths;
  const growth = Math.pow(1 + i, termMonths);
  return (loanAmount * (i * growth)) / (growth - 1);
}

export interface HousingPaymentInput {
  homePrice: number;
  downPaymentPct: number;
  annualMortgageRate: number;
  /** Annual property tax as a share of home value, e.g. 0.018. */
  propertyTaxRate: number;
  /** Annual homeowners insurance in dollars. */
  annualInsurance: number;
  termMonths?: number;
}

export interface HousingPayment {
  loanAmount: number;
  principalAndInterest: number;
  propertyTax: number;
  insurance: number;
  total: number;
}

export function housingPayment(input: HousingPaymentInput): HousingPayment {
  const loanAmount = input.homePrice * (1 - input.downPaymentPct);
  const principalAndInterest = monthlyPrincipalAndInterest(
    loanAmount,
    input.annualMortgageRate,
    input.termMonths ?? DEFAULT_TERM_MONTHS,
  );
  const propertyTax = (input.homePrice * input.propertyTaxRate) / 12;
  const insurance = input.annualInsurance / 12;
  return {
    loanAmount,
    principalAndInterest,
    propertyTax,
    insurance,
    total: principalAndInterest + propertyTax + insurance,
  };
}

/** DTI = (housing + non-housing debt) / gross monthly income. */
export function backEndDti(
  housingPaymentMonthly: number,
  monthlyNonHousingDebt: number,
  grossMonthlyIncome: number,
): number {
  if (grossMonthlyIncome <= 0) return Number.POSITIVE_INFINITY;
  return (housingPaymentMonthly + monthlyNonHousingDebt) / grossMonthlyIncome;
}

export interface MortgageGate {
  dti: number;
  dtiLimit: number;
  passes: boolean;
}

/** Passes when DTI is at or below the limit (default 43%, user-adjustable). */
export function mortgageGate(dti: number, dtiLimit: number): MortgageGate {
  // Small tolerance so a DTI that equals the limit is not failed by float error.
  return { dti, dtiLimit, passes: dti <= dtiLimit + 1e-12 };
}
