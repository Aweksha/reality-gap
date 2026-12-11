/** Runs the whole engine for one set of inputs. Pure: same inputs, same output. */
import { EssentialExpenses, MiscAllocation, miscAmount, monthlySurplus, totalEssentials } from './budget';
import { GapClassification, classifyGap } from './classify';
import { FieldError, IncomeInput, IncomeLimits, grossAnnualIncome, validateIncome } from './income';
import { HousingPayment, MortgageGate, backEndDti, housingPayment, mortgageGate } from './mortgage';
import { NetIncome, netIncome } from './tax';
import { TimelineResult, emergencyFundTarget, simulateTimeline } from './timeline';
import { TaxRules } from './types';

export interface AffordabilityInput {
  income: IncomeInput;
  /** Needed unless netMonthlyOverride is given (e.g. a state whose rules aren't loaded yet). */
  taxRules?: TaxRules;
  /** FR-TAX-6: if set, replaces the estimated net monthly income. */
  netMonthlyOverride?: number;
  expenses: EssentialExpenses;
  misc: MiscAllocation;
  monthlyNonHousingDebt: number;
  currentSavings: number;
  emergencyFundMonths: 1 | 3 | 6;
  homePrice: number;
  downPaymentPct: number;
  closingCostPct: number;
  annualAppreciation: number;
  annualMortgageRate: number;
  propertyTaxRate: number;
  annualInsurance: number;
  dtiLimit: number;
  incomeLimits?: IncomeLimits;
}

export type AffordabilityResult =
  | { ok: false; errors: FieldError[] }
  | {
      ok: true;
      grossAnnual: number;
      grossMonthly: number;
      /** Estimated taxes; null when tax rules weren't available and an override was used. */
      net: NetIncome | null;
      netMonthly: number;
      essentials: number;
      misc: number;
      /** monthly_non_housing_debt (FR-DBT-2). */
      debt: number;
      surplus: number;
      timeline: TimelineResult;
      /** 'target-month' when the savings gate is met; otherwise today's price. */
      mortgageEvaluatedAt: 'target-month' | 'today';
      housing: HousingPayment;
      mortgage: MortgageGate;
      classification: GapClassification;
    };

export function runAffordability(input: AffordabilityInput): AffordabilityResult {
  const errors = validateIncome(input.income, input.incomeLimits);
  if (input.netMonthlyOverride !== undefined && !(input.netMonthlyOverride >= 0)) {
    errors.push({ field: 'netMonthlyOverride', message: "Take-home pay can't be negative." });
  }
  if (!input.taxRules && input.netMonthlyOverride === undefined) {
    errors.push({
      field: 'taxRules',
      message: 'Tax rules for this state are not available yet. Enter your own monthly take-home pay instead.',
    });
  }
  if (errors.length > 0) return { ok: false, errors };

  const grossAnnual = grossAnnualIncome(input.income);
  const grossMonthly = grossAnnual / 12;
  const net = input.taxRules ? netIncome(grossAnnual, input.taxRules) : null;
  // One of the two is defined: checked above.
  const netMonthly = input.netMonthlyOverride ?? net!.netMonthly;
  const essentials = totalEssentials(input.expenses);
  const misc = miscAmount(input.misc, netMonthly);
  const surplus = monthlySurplus(netMonthly, essentials, input.monthlyNonHousingDebt, misc);

  const timeline = simulateTimeline({
    monthlySurplus: surplus,
    currentSavings: input.currentSavings,
    emergencyFundTarget: emergencyFundTarget(essentials, input.emergencyFundMonths),
    homePrice: input.homePrice,
    downPaymentPct: input.downPaymentPct,
    closingCostPct: input.closingCostPct,
    annualAppreciation: input.annualAppreciation,
  });

  // The mortgage is evaluated at the price when the savings gate is met (spec 5.6).
  const reached = timeline.status === 'reached' || timeline.status === 'already-reached';
  const housing = housingPayment({
    homePrice: reached ? timeline.finalHomePrice : input.homePrice,
    downPaymentPct: input.downPaymentPct,
    annualMortgageRate: input.annualMortgageRate,
    propertyTaxRate: input.propertyTaxRate,
    annualInsurance: input.annualInsurance,
  });
  const mortgage = mortgageGate(
    backEndDti(housing.total, input.monthlyNonHousingDebt, grossMonthly),
    input.dtiLimit,
  );

  return {
    ok: true,
    grossAnnual,
    grossMonthly,
    net,
    netMonthly,
    essentials,
    misc,
    debt: input.monthlyNonHousingDebt,
    surplus,
    timeline,
    mortgageEvaluatedAt: reached ? 'target-month' : 'today',
    housing,
    mortgage,
    classification: classifyGap(surplus, timeline, mortgage.passes),
  };
}
