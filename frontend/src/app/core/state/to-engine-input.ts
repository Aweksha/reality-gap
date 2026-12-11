import { AffordabilityInput, IncomeInput } from '../../engine';
import { toEngineTaxRules } from '../api/public-data';
import { Answers } from './answers';
import { PublicDataSnapshot } from './public-data-snapshot';

const pct = (value: number | null): number => (value ?? 0) / 100;
const amount = (value: number | null): number => value ?? 0;

export function toIncomeInput(income: Answers['income']): IncomeInput {
  return income.kind === 'salaried'
    ? { kind: 'salaried', annualSalary: amount(income.annualSalary) }
    : {
        kind: 'hourly',
        hourlyRate: amount(income.hourlyRate),
        hoursPerWeek: amount(income.hoursPerWeek),
        weeksPerYear: amount(income.weeksPerYear),
      };
}

/** Maps questionnaire answers plus public data to the engine's input. Percents become fractions. */
export function toEngineInput(answers: Answers, data: PublicDataSnapshot): AffordabilityInput {
  const { income, expenses, debt, savings, housing } = answers;
  return {
    income: toIncomeInput(income),
    taxRules: data.taxRules ? toEngineTaxRules(data.taxRules) : undefined,
    netMonthlyOverride: income.useNetOverride ? amount(income.netMonthlyOverride) : undefined,
    expenses: {
      housing: amount(expenses.housing),
      utilities: amount(expenses.utilities),
      food: amount(expenses.food),
      transportation: amount(expenses.transportation),
      healthcare: amount(expenses.healthcare),
    },
    misc:
      expenses.miscKind === 'percentOfNet'
        ? { kind: 'percentOfNet', percent: pct(expenses.miscPercent) }
        : expenses.miscKind === 'fixed'
          ? { kind: 'fixed', amount: amount(expenses.miscAmount) }
          : { kind: 'none' },
    monthlyNonHousingDebt: amount(debt.monthlyNonHousingDebt),
    currentSavings: amount(savings.currentSavings),
    emergencyFundMonths: savings.emergencyFundMonths,
    homePrice: data.market.entry_tier_value,
    downPaymentPct: housing.downPaymentPercent / 100,
    closingCostPct: pct(housing.closingCostPercent),
    annualAppreciation: pct(housing.appreciationPercent),
    annualMortgageRate: pct(housing.mortgageRatePercent),
    propertyTaxRate: pct(housing.propertyTaxRatePercent),
    annualInsurance: amount(housing.annualInsurance),
    dtiLimit: pct(housing.dtiLimitPercent),
  };
}
