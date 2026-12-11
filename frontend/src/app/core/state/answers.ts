/** What the user enters in the questionnaire. Dollar amounts are monthly unless named annual; rates are percents as typed. */

export interface LocationAnswers {
  state: string;
  marketId: string;
}

export interface IncomeAnswers {
  kind: 'salaried' | 'hourly';
  annualSalary: number | null;
  hourlyRate: number | null;
  hoursPerWeek: number | null;
  weeksPerYear: number | null;
  useNetOverride: boolean;
  netMonthlyOverride: number | null;
}

export interface ExpenseAnswers {
  housing: number | null;
  utilities: number | null;
  food: number | null;
  transportation: number | null;
  healthcare: number | null;
  miscKind: 'none' | 'percentOfNet' | 'fixed';
  miscPercent: number | null;
  miscAmount: number | null;
}

export interface DebtAnswers {
  monthlyNonHousingDebt: number | null;
}

export interface SavingsAnswers {
  currentSavings: number | null;
  emergencyFundMonths: 1 | 3 | 6;
}

export interface HousingAnswers {
  downPaymentPercent: 3 | 5 | 10 | 20;
  appreciationPercent: number | null;
  closingCostPercent: number | null;
  mortgageRatePercent: number | null;
  propertyTaxRatePercent: number | null;
  annualInsurance: number | null;
  dtiLimitPercent: number | null;
}

export interface Answers {
  location: LocationAnswers;
  income: IncomeAnswers;
  expenses: ExpenseAnswers;
  debt: DebtAnswers;
  savings: SavingsAnswers;
  housing: HousingAnswers;
}
