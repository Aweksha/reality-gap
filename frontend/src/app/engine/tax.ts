/** Federal, FICA and state income tax (FR-TAX, spec 5.1). Single filer, standard deduction only. */
import { FicaRule, FederalTaxRule, StateTaxRule, TaxBracket, TaxRules } from './types';

/** Tax on `taxable` income under progressive marginal brackets. */
export function progressiveTax(taxable: number, brackets: TaxBracket[]): number {
  let tax = 0;
  let lower = 0;
  for (const { upTo, rate } of brackets) {
    if (taxable <= lower) break;
    const top = upTo === null ? taxable : Math.min(taxable, upTo);
    tax += (top - lower) * rate;
    if (upTo === null) break;
    lower = upTo;
  }
  return tax;
}

export function federalIncomeTax(gross: number, rule: FederalTaxRule): number {
  return progressiveTax(Math.max(0, gross - rule.standardDeduction), rule.brackets);
}

export interface FicaBreakdown {
  socialSecurity: number;
  medicare: number;
  total: number;
}

export function ficaTax(gross: number, rule: FicaRule): FicaBreakdown {
  const socialSecurity = Math.min(gross, rule.socialSecurityWageBase) * rule.socialSecurityRate;
  const medicare =
    gross * rule.medicareRate +
    Math.max(0, gross - rule.additionalMedicareThreshold) * rule.additionalMedicareRate;
  return { socialSecurity, medicare, total: socialSecurity + medicare };
}

/** States with no income tax return 0, not an error (FR-TAX-3, T8). */
export function stateIncomeTax(gross: number, rule: StateTaxRule): number {
  if (!rule.hasIncomeTax) return 0;
  const taxable = Math.max(0, gross - rule.standardDeduction - rule.personalExemption);
  return progressiveTax(taxable, rule.brackets);
}

export interface NetIncome {
  taxYear: number;
  gross: number;
  federal: number;
  fica: FicaBreakdown;
  state: number;
  totalTax: number;
  netAnnual: number;
  netMonthly: number;
}

/** FR-TAX-5: gross, each tax, net annual and net monthly. Full precision; round only for display. */
export function netIncome(gross: number, rules: TaxRules): NetIncome {
  const federal = federalIncomeTax(gross, rules.federal);
  const fica = ficaTax(gross, rules.fica);
  const state = stateIncomeTax(gross, rules.state);
  const totalTax = federal + fica.total + state;
  const netAnnual = gross - totalTax;
  return {
    taxYear: rules.federal.taxYear,
    gross,
    federal,
    fica,
    state,
    totalTax,
    netAnnual,
    netMonthly: netAnnual / 12,
  };
}
