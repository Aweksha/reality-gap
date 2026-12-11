/** A complete set of questionnaire answers. Used only by specs. */
import { Answers } from '../app/core/state/answers';

export const ANSWERS: Answers = {
  location: { state: 'TX', marketId: 'city-38128' },
  income: {
    kind: 'salaried',
    annualSalary: 45_000,
    hourlyRate: null,
    hoursPerWeek: null,
    weeksPerYear: 52,
    useNetOverride: false,
    netMonthlyOverride: null,
  },
  expenses: {
    housing: 1_100, utilities: 200, food: 400, transportation: 250, healthcare: 150,
    miscKind: 'none', miscPercent: null, miscAmount: null,
  },
  debt: { monthlyNonHousingDebt: 300 },
  savings: { currentSavings: 2_000, emergencyFundMonths: 1 },
  housing: {
    downPaymentPercent: 5,
    appreciationPercent: 3,
    closingCostPercent: 3,
    mortgageRatePercent: 6.23,
    propertyTaxRatePercent: 1.8,
    annualInsurance: 2_400,
    dtiLimitPercent: 43,
  },
};
