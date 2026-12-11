/**
 * Assumption defaults the spec names. Each is shown to the user and editable.
 * Market-specific defaults (appreciation, mortgage rate) come from the API instead.
 */
export const SPEC_DEFAULTS = {
  /** FR-HSG-5: estimated closing cost, percent of price. */
  closingCostPercent: 3,
  /** FR-MTG-4: back-end DTI limit, percent. */
  dtiLimitPercent: 43,
  /** FR-INC-3. */
  weeksPerYear: 52,
  /** FR-SAV-2: first option shown. */
  emergencyFundMonths: 3 as const,
  /** FR-HSG-2: first option shown. */
  downPaymentPercent: 5 as const,
};

export const EMERGENCY_FUND_OPTIONS = [1, 3, 6] as const;
export const DOWN_PAYMENT_OPTIONS = [3, 5, 10, 20] as const;
