/**
 * "How we calculated this" (FR-DSH-4, NFR-10): for every number on the results,
 * its formula, the inputs it used, and where each input came from. Pure: no
 * Angular imports, so it is unit tested like the engine.
 */
import { ApiSource } from '../api/api-types';
import { Answers } from '../state/answers';
import { PublicDataSnapshot } from '../state/public-data-snapshot';
import { AffordabilityResult, cashTarget, trailingAnnualizedAppreciation } from '../../engine';
import { Format } from './format';

export type AffordabilityOk = Extract<AffordabilityResult, { ok: true }>;

/** Where an input came from. */
export type Provenance =
  | { kind: 'answer'; step: string }
  | { kind: 'source'; source: ApiSource; taxYear?: number; derivation?: string }
  | { kind: 'assumption'; note: string }
  | { kind: 'derived'; note: string }
  | { kind: 'calculated'; metric: MetricId };

export interface ExplainInput {
  label: string;
  value: number | string;
  format: Format;
  from: Provenance;
}

export interface Explanation {
  id: MetricId;
  label: string;
  value: number | string | null;
  format: Format;
  formula: string;
  inputs: ExplainInput[];
  notes: string[];
}

export type MetricId =
  | 'grossAnnual'
  | 'grossMonthly'
  | 'federalTax'
  | 'ficaTax'
  | 'stateTax'
  | 'netMonthly'
  | 'essentials'
  | 'misc'
  | 'debt'
  | 'surplus'
  | 'homeValue'
  | 'cashTargetToday'
  | 'cashTargetAtGoal'
  | 'principalAndInterest'
  | 'housingPayment'
  | 'monthlySavings'
  | 'emergencyFund'
  | 'timeToTarget'
  | 'dti'
  | 'gap';

export type Explanations = Partial<Record<MetricId, Explanation>>;

const answer = (step: string): Provenance => ({ kind: 'answer', step });
const calc = (metric: MetricId): Provenance => ({ kind: 'calculated', metric });

const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;

/** Was this assumption left at the default the app filled in, or changed by the user? */
function defaultOrAnswer(valuePercent: number | null, defaultPercent: number | null, places: number) {
  return valuePercent !== null && defaultPercent !== null && round(defaultPercent, places) === valuePercent;
}

export function explainResult(r: AffordabilityOk, answers: Answers, data: PublicDataSnapshot): Explanations {
  const { income, expenses, savings, housing } = answers;
  const market = data.market;
  const rules = data.taxRules;
  const out: Explanations = {};
  const add = (e: Explanation) => (out[e.id] = e);

  // ---- Your Reality -------------------------------------------------------

  add(
    income.kind === 'salaried'
      ? {
          id: 'grossAnnual',
          label: 'Gross income, yearly',
          value: r.grossAnnual,
          format: 'currency',
          formula: 'Gross yearly income = your yearly salary',
          inputs: [{ label: 'Yearly salary', value: income.annualSalary ?? 0, format: 'currency', from: answer('Income') }],
          notes: [],
        }
      : {
          id: 'grossAnnual',
          label: 'Gross income, yearly',
          value: r.grossAnnual,
          format: 'currency',
          formula: 'Gross yearly income = hourly rate × hours per week × weeks per year',
          inputs: [
            { label: 'Hourly rate', value: income.hourlyRate ?? 0, format: 'currency-cents', from: answer('Income') },
            { label: 'Hours per week', value: income.hoursPerWeek ?? 0, format: 'number', from: answer('Income') },
            { label: 'Weeks per year', value: income.weeksPerYear ?? 0, format: 'number', from: answer('Income') },
          ],
          notes: [],
        },
  );

  add({
    id: 'grossMonthly',
    label: 'Gross income, monthly',
    value: r.grossMonthly,
    format: 'currency',
    formula: 'Gross monthly income = gross yearly income ÷ 12',
    inputs: [{ label: 'Gross yearly income', value: r.grossAnnual, format: 'currency', from: calc('grossAnnual') }],
    notes: [],
  });

  if (r.net && rules) {
    const fed = rules.federal;
    add({
      id: 'federalTax',
      label: 'Federal income tax, yearly',
      value: r.net.federal,
      format: 'currency',
      formula:
        'Taxable income = gross yearly income − standard deduction. Each bracket rate applies only to the part of taxable income inside that bracket.',
      inputs: [
        { label: 'Gross yearly income', value: r.grossAnnual, format: 'currency', from: calc('grossAnnual') },
        {
          label: 'Standard deduction (single)',
          value: fed.standard_deduction,
          format: 'currency',
          from: { kind: 'source', source: fed.source, taxYear: fed.tax_year },
        },
        {
          label: 'Brackets',
          value: describeBrackets(fed.brackets),
          format: 'text',
          from: { kind: 'source', source: fed.source, taxYear: fed.tax_year },
        },
      ],
      notes: ['Assumes a single filer with no dependents, taking the standard deduction and no credits.'],
    });

    const fica = rules.fica;
    add({
      id: 'ficaTax',
      label: 'Social Security and Medicare (FICA), yearly',
      value: r.net.fica.total,
      format: 'currency',
      formula:
        'Social Security = rate × the smaller of gross income and the wage base. Medicare = rate × gross income, plus the additional rate on income above its threshold.',
      inputs: [
        { label: 'Gross yearly income', value: r.grossAnnual, format: 'currency', from: calc('grossAnnual') },
        { label: 'Social Security rate', value: fica.social_security_rate, format: 'rate', from: ficaSource(rules) },
        { label: 'Social Security wage base', value: fica.social_security_wage_base, format: 'currency', from: ficaSource(rules) },
        { label: 'Medicare rate', value: fica.medicare_rate, format: 'rate', from: ficaSource(rules) },
        { label: 'Additional Medicare rate', value: fica.additional_medicare_rate, format: 'rate', from: ficaSource(rules) },
        { label: 'Additional Medicare threshold', value: fica.additional_medicare_threshold, format: 'currency', from: ficaSource(rules) },
      ],
      notes: [
        `Social Security ${fmtShort(r.net.fica.socialSecurity)} + Medicare ${fmtShort(r.net.fica.medicare)}.`,
      ],
    });

    const st = rules.state;
    const stateSource: Provenance = { kind: 'source', source: st.source, taxYear: st.tax_year };
    add({
      id: 'stateTax',
      label: `${st.state} state income tax, yearly`,
      value: r.net.state,
      format: 'currency',
      formula: st.has_income_tax
        ? 'Taxable income = gross yearly income − state deduction − personal exemption, taxed through the state brackets.'
        : `${st.state} has no state income tax on wages, so this is $0.`,
      inputs: st.has_income_tax
        ? [
            { label: 'Gross yearly income', value: r.grossAnnual, format: 'currency', from: calc('grossAnnual') },
            { label: 'State standard deduction', value: st.standard_deduction, format: 'currency', from: stateSource },
            { label: 'Personal exemption', value: st.personal_exemption, format: 'currency', from: stateSource },
            { label: 'Brackets', value: describeBrackets(st.brackets), format: 'text', from: stateSource },
          ]
        : [{ label: 'Has a state income tax', value: 'No', format: 'text', from: stateSource }],
      notes: ['Local income taxes are not included yet.'],
    });
  }

  add(
    r.net && !income.useNetOverride
      ? {
          id: 'netMonthly',
          label: 'Take-home pay, monthly (estimated)',
          value: r.netMonthly,
          format: 'currency',
          formula: 'Take-home pay = (gross yearly income − federal tax − FICA − state tax) ÷ 12',
          inputs: [
            { label: 'Gross yearly income', value: r.grossAnnual, format: 'currency', from: calc('grossAnnual') },
            { label: 'Federal income tax', value: r.net.federal, format: 'currency', from: calc('federalTax') },
            { label: 'FICA', value: r.net.fica.total, format: 'currency', from: calc('ficaTax') },
            { label: 'State income tax', value: r.net.state, format: 'currency', from: calc('stateTax') },
          ],
          notes: [`Uses ${r.net.taxYear} tax rules.`],
        }
      : {
          id: 'netMonthly',
          label: 'Take-home pay, monthly (yours)',
          value: r.netMonthly,
          format: 'currency',
          formula: 'Take-home pay = the monthly amount you entered',
          inputs: [{ label: 'Monthly take-home pay', value: r.netMonthly, format: 'currency', from: answer('Income') }],
          notes: data.taxRulesMessage ? [data.taxRulesMessage] : ['You chose to enter your own take-home pay.'],
        },
  );

  add({
    id: 'essentials',
    label: 'Essential costs, monthly',
    value: r.essentials,
    format: 'currency',
    formula: 'Essentials = housing + utilities + food + transportation + healthcare',
    inputs: (['housing', 'utilities', 'food', 'transportation', 'healthcare'] as const).map(key => ({
      label: key[0].toUpperCase() + key.slice(1),
      value: expenses[key] ?? 0,
      format: 'currency' as const,
      from: answer('Essential expenses'),
    })),
    notes: [],
  });

  if (r.misc > 0) {
    add({
      id: 'misc',
      label: 'Other spending, monthly',
      value: r.misc,
      format: 'currency',
      formula:
        expenses.miscKind === 'percentOfNet'
          ? 'Other spending = take-home pay × the percent you chose'
          : 'Other spending = the fixed amount you entered',
      inputs:
        expenses.miscKind === 'percentOfNet'
          ? [
              { label: 'Take-home pay', value: r.netMonthly, format: 'currency', from: calc('netMonthly') },
              { label: 'Percent', value: (expenses.miscPercent ?? 0) / 100, format: 'percent', from: answer('Essential expenses') },
            ]
          : [{ label: 'Fixed amount', value: r.misc, format: 'currency', from: answer('Essential expenses') }],
      notes: [],
    });
  }

  add({
    id: 'debt',
    label: 'Debt payments, monthly',
    value: r.debt,
    format: 'currency',
    formula: 'Your total monthly payments on student, car, credit card and other loans',
    inputs: [{ label: 'Monthly debt payments', value: r.debt, format: 'currency', from: answer('Debt') }],
    notes: [],
  });

  add({
    id: 'surplus',
    label: 'Monthly surplus',
    value: r.surplus,
    format: 'currency',
    formula: 'Surplus = take-home pay − essentials − other spending − debt payments',
    inputs: [
      { label: 'Take-home pay', value: r.netMonthly, format: 'currency', from: calc('netMonthly') },
      { label: 'Essentials', value: r.essentials, format: 'currency', from: calc('essentials') },
      ...(r.misc > 0 ? [{ label: 'Other spending', value: r.misc, format: 'currency' as const, from: calc('misc') }] : []),
      { label: 'Debt payments', value: r.debt, format: 'currency', from: calc('debt') },
    ],
    notes: r.surplus <= 0 ? ['A surplus of $0 or less means there is nothing to save, so the savings timeline does not run.'] : [],
  });

  // ---- Housing Reality ----------------------------------------------------

  const marketSource: Provenance = { kind: 'source', source: market.source };
  add({
    id: 'homeValue',
    label: `${market.value_label}, today`,
    value: market.entry_tier_value,
    format: 'currency',
    formula: `The latest ${market.value_label.toLowerCase()} for ${market.name}`,
    inputs: [{ label: market.value_label, value: market.entry_tier_value, format: 'currency', from: marketSource }],
    notes: [
      `Matched to the ${market.name} market (${market.geography_level}-level data${market.county_name ? `, ${market.county_name}` : ''}).`,
      "This is Zillow's bottom-tier home value: a typical price for homes in the lower third of the market, not a specific percentile.",
    ],
  });

  const downPct = housing.downPaymentPercent / 100;
  const closingPct = (housing.closingCostPercent ?? 0) / 100;
  const closingFrom: Provenance =
    housing.closingCostPercent === 3
      ? { kind: 'assumption', note: 'Default estimate of 3% of the price. You can change it.' }
      : answer('Housing target');

  add({
    id: 'cashTargetToday',
    label: `Cash needed today (${housing.downPaymentPercent}% down + closing)`,
    value: cashTarget(market.entry_tier_value, downPct, closingPct),
    format: 'currency',
    formula: 'Cash needed = price × down payment % + price × closing cost %',
    inputs: [
      { label: 'Price', value: market.entry_tier_value, format: 'currency', from: calc('homeValue') },
      { label: 'Down payment', value: downPct, format: 'percent', from: answer('Housing target') },
      { label: 'Closing costs', value: closingPct, format: 'percent', from: closingFrom },
    ],
    notes: [],
  });

  const appreciationDefault = trailingAnnualizedAppreciation(market.history);
  const appreciationFrom: Provenance = defaultOrAnswer(
    housing.appreciationPercent,
    appreciationDefault === null ? null : appreciationDefault * 100,
    2,
  )
    ? {
        kind: 'source',
        source: market.source,
        derivation: "Annualized change in this market's value over the last 5 years: (latest ÷ value 60 months earlier)^(1/5) − 1.",
      }
    : answer('Housing target');
  const compoundingNote =
    'Prices grow each month by the yearly rate ÷ 12. Monthly compounding is a simplification, and real prices rise and fall.';

  if (r.timeline.status === 'reached') {
    add({
      id: 'cashTargetAtGoal',
      label: 'Cash needed when you get there',
      value: r.timeline.finalCashTarget,
      format: 'currency',
      formula:
        'Price each month = last month’s price × (1 + yearly growth ÷ 12). Cash needed = that price × (down payment % + closing cost %).',
      inputs: [
        { label: 'Price today', value: market.entry_tier_value, format: 'currency', from: calc('homeValue') },
        { label: 'Yearly price growth', value: (housing.appreciationPercent ?? 0) / 100, format: 'rate', from: appreciationFrom },
        { label: 'Months until the goal', value: r.timeline.monthsToTarget ?? 0, format: 'number', from: calc('timeToTarget') },
        { label: 'Price at that point', value: r.timeline.finalHomePrice, format: 'currency', from: calc('timeToTarget') },
      ],
      notes: [compoundingNote],
    });
  }

  const ratePercent = housing.mortgageRatePercent;
  const rateFrom: Provenance =
    data.mortgageRate && defaultOrAnswer(ratePercent, data.mortgageRate.rate * 100, 3)
      ? { kind: 'source', source: data.mortgageRate.source }
      : answer('Housing target');
  const priceForMortgage = r.mortgageEvaluatedAt === 'target-month' ? r.timeline.finalHomePrice : market.entry_tier_value;
  const priceNote =
    r.mortgageEvaluatedAt === 'target-month'
      ? 'Uses the price when you reach the down payment, not today’s price.'
      : 'You don’t reach the down payment on these numbers, so this uses today’s price.';

  add({
    id: 'principalAndInterest',
    label: 'Principal and interest, monthly',
    value: r.housing.principalAndInterest,
    format: 'currency',
    formula: 'Payment = L × i(1 + i)^n ÷ ((1 + i)^n − 1), where L = loan amount, i = yearly rate ÷ 12, n = 360 months',
    inputs: [
      { label: 'Home price', value: priceForMortgage, format: 'currency', from: calc(r.mortgageEvaluatedAt === 'target-month' ? 'cashTargetAtGoal' : 'homeValue') },
      {
        label: 'Loan amount',
        value: r.housing.loanAmount,
        format: 'currency',
        from: { kind: 'derived', note: `Price × (1 − ${housing.downPaymentPercent}% down payment)` },
      },
      { label: 'Mortgage rate, 30-year fixed', value: (ratePercent ?? 0) / 100, format: 'rate', from: rateFrom },
      { label: 'Term', value: '30 years (360 months)', format: 'text', from: { kind: 'assumption', note: 'MVP 1 models a 30-year fixed mortgage.' } },
    ],
    notes: [priceNote, 'Private mortgage insurance (PMI) and HOA fees are not included yet.'],
  });

  add({
    id: 'housingPayment',
    label: 'Estimated monthly housing payment',
    value: r.housing.total,
    format: 'currency',
    formula: 'Housing payment = principal and interest + property tax ÷ 12 + insurance ÷ 12',
    inputs: [
      { label: 'Principal and interest', value: r.housing.principalAndInterest, format: 'currency', from: calc('principalAndInterest') },
      { label: 'Property tax rate, yearly', value: (housing.propertyTaxRatePercent ?? 0) / 100, format: 'rate', from: answer('Housing target') },
      { label: 'Property tax, monthly', value: r.housing.propertyTax, format: 'currency', from: { kind: 'derived', note: 'Home price × property tax rate ÷ 12' } },
      { label: 'Home insurance, yearly', value: housing.annualInsurance ?? 0, format: 'currency', from: answer('Housing target') },
    ],
    notes: [priceNote, 'Property tax and insurance are your estimates.'],
  });

  // ---- Current Gap --------------------------------------------------------

  add({
    id: 'monthlySavings',
    label: 'Monthly savings',
    value: Math.max(0, r.surplus),
    format: 'currency',
    formula: 'Monthly savings = your monthly surplus, if it is above $0',
    inputs: [{ label: 'Monthly surplus', value: r.surplus, format: 'currency', from: calc('surplus') }],
    notes: ['Savings are held as cash: no investment return is included.'],
  });

  add({
    id: 'emergencyFund',
    label: 'Emergency fund still to save',
    value: r.timeline.emergencyFundGap,
    format: 'currency',
    formula:
      'Emergency fund target = essentials × months chosen. Gap = target − current savings. Savings fill the emergency fund first.',
    inputs: [
      { label: 'Essentials, monthly', value: r.essentials, format: 'currency', from: calc('essentials') },
      { label: 'Months of essentials', value: savings.emergencyFundMonths, format: 'number', from: answer('Savings') },
      { label: 'Current savings', value: savings.currentSavings ?? 0, format: 'currency', from: answer('Savings') },
    ],
    notes:
      r.timeline.emergencyFundGap === 0
        ? ['Your current savings already cover the emergency fund.']
        : r.timeline.monthsToEmergencyFund !== null
          ? [`At your savings rate it fills in ${r.timeline.monthsToEmergencyFund} months.`]
          : ['At this savings rate the emergency fund does not fill.'],
  });

  add({
    id: 'timeToTarget',
    label: 'Time to your down payment',
    value: timeValue(r),
    format: typeof timeValue(r) === 'number' ? 'months' : 'text',
    formula:
      'Month by month for up to 30 years: add the surplus to savings (emergency fund first), grow the home price, recompute the cash needed, and stop when the down payment fund covers it.',
    inputs: [
      { label: 'Monthly savings', value: Math.max(0, r.surplus), format: 'currency', from: calc('monthlySavings') },
      { label: 'Current savings', value: savings.currentSavings ?? 0, format: 'currency', from: answer('Savings') },
      { label: 'Emergency fund target', value: r.essentials * savings.emergencyFundMonths, format: 'currency', from: calc('emergencyFund') },
      { label: 'Cash needed today', value: cashTarget(market.entry_tier_value, downPct, closingPct), format: 'currency', from: calc('cashTargetToday') },
      { label: 'Yearly price growth', value: (housing.appreciationPercent ?? 0) / 100, format: 'rate', from: appreciationFrom },
    ],
    notes: [compoundingNote, ...timeNotes(r)],
  });

  const dtiLimitFrom: Provenance =
    housing.dtiLimitPercent === 43
      ? { kind: 'assumption', note: 'A common lender limit of 43%. You can change it.' }
      : answer('Housing target');
  add({
    id: 'dti',
    label: 'Debt-to-income ratio',
    value: r.mortgage.dti,
    format: 'percent',
    formula: 'DTI = (housing payment + monthly debt payments) ÷ gross monthly income. The gate passes when DTI is at or below the limit.',
    inputs: [
      { label: 'Housing payment', value: r.housing.total, format: 'currency', from: calc('housingPayment') },
      { label: 'Debt payments', value: r.debt, format: 'currency', from: calc('debt') },
      { label: 'Gross monthly income', value: r.grossMonthly, format: 'currency', from: calc('grossMonthly') },
      { label: 'DTI limit', value: r.mortgage.dtiLimit, format: 'percent', from: dtiLimitFrom },
    ],
    notes: [
      r.mortgage.passes
        ? 'At or below the limit: a lender may approve a payment like this. This is an estimate, not a lending decision.'
        : 'Above the limit: a lender may not approve a payment this size. This is an estimate, not a lending decision.',
    ],
  });

  add({
    id: 'gap',
    label: 'Gap classification',
    value: GAP_NAMES[r.classification],
    format: 'text',
    formula:
      'Achievable Path: both gates pass within 30 years. Mortgage Qualification Gap: the down payment is reached but DTI is above the limit. Housing Market Gap: savings are positive but the cash needed grows at least as fast. Income Gap: no surplus, or not reachable within 30 years.',
    inputs: [
      { label: 'Monthly surplus', value: r.surplus, format: 'currency', from: calc('surplus') },
      { label: 'Time to your down payment', value: timeValue(r), format: typeof timeValue(r) === 'number' ? 'months' : 'text', from: calc('timeToTarget') },
      { label: 'Mortgage gate', value: r.mortgage.passes ? 'PASS' : 'FAIL', format: 'text', from: calc('dti') },
    ],
    notes: [],
  });

  return out;
}

export const GAP_NAMES = {
  'income-gap': 'Income Gap',
  'housing-market-gap': 'Housing Market Gap',
  'mortgage-qualification-gap': 'Mortgage Qualification Gap',
  'achievable-path': 'Achievable Path',
} as const;

function timeValue(r: AffordabilityOk): number | string {
  switch (r.timeline.status) {
    case 'reached':
      return r.timeline.monthsToTarget!;
    case 'already-reached':
      return 'Already reached';
    case 'not-reachable':
      return 'Not within 30 years';
    case 'structurally-impossible':
      return 'Not possible with no surplus';
  }
}

function timeNotes(r: AffordabilityOk): string[] {
  if (r.timeline.status === 'not-reachable' && r.timeline.gapWidening) {
    return ['By the end, the cash needed grows by more each month than you save, so the gap widens.'];
  }
  return [];
}

function ficaSource(rules: NonNullable<PublicDataSnapshot['taxRules']>): Provenance {
  return { kind: 'source', source: rules.fica.source, taxYear: rules.fica.tax_year };
}

function describeBrackets(brackets: { up_to: number | null; rate: number }[]): string {
  if (brackets.length === 0) return 'None';
  const rates = brackets.map(b => `${round(b.rate * 100, 2)}%`);
  return brackets.length === 1 ? `Flat ${rates[0]}` : `${brackets.length} brackets, ${rates[0]} to ${rates[rates.length - 1]}`;
}

function fmtShort(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}
