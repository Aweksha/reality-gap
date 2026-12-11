/**
 * Shared engine types. The engine is pure TypeScript: no Angular or other UI
 * imports (NFR-8), and every rate, rule and threshold arrives as an input.
 */

/** Where a public number came from, shown in the "How we calculated this" panel. */
export interface SourceRef {
  name: string;
  url: string;
  observationDate?: string;
  retrievedDate?: string;
}

/** One marginal bracket. `upTo` is the top of the bracket; null means no ceiling. */
export interface TaxBracket {
  upTo: number | null;
  rate: number;
}

export interface FederalTaxRule {
  taxYear: number;
  standardDeduction: number;
  brackets: TaxBracket[];
  source: SourceRef;
}

export interface FicaRule {
  taxYear: number;
  socialSecurityRate: number;
  socialSecurityWageBase: number;
  medicareRate: number;
  additionalMedicareRate: number;
  additionalMedicareThreshold: number;
  source: SourceRef;
}

export interface StateTaxRule {
  taxYear: number;
  state: string;
  hasIncomeTax: boolean;
  standardDeduction: number;
  personalExemption: number;
  brackets: TaxBracket[];
  source: SourceRef;
}

export interface TaxRules {
  federal: FederalTaxRule;
  fica: FicaRule;
  state: StateTaxRule;
}
