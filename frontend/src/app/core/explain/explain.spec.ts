import { runAffordability } from '../../engine';
import { HOUSTON, MORTGAGE_RATE, TAX_2026_TX } from '../../../testing/api-fixtures';
import { ANSWERS } from '../../../testing/answers-fixture';
import { Answers } from '../state/answers';
import { PublicDataSnapshot } from '../state/public-data-snapshot';
import { toEngineInput } from '../state/to-engine-input';
import { AffordabilityOk, Explanation, explainResult } from './explain';
import { formatValue } from './format';

const DATA: PublicDataSnapshot = { market: HOUSTON, taxRules: TAX_2026_TX, taxRulesMessage: null, mortgageRate: MORTGAGE_RATE };

function explain(answers: Answers = ANSWERS, data: PublicDataSnapshot = DATA) {
  const r = runAffordability(toEngineInput(answers, data));
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return { r: r as AffordabilityOk, e: explainResult(r, answers, data) };
}

const all = (e: ReturnType<typeof explain>['e']) => Object.values(e) as Explanation[];

describe('explainResult (FR-DSH-4, NFR-10, phase 5 gate)', () => {
  it('gives every number a formula and every input a source', () => {
    const { e } = explain();
    expect(all(e).length).toBeGreaterThanOrEqual(18);
    for (const x of all(e)) {
      expect(x.formula.length, x.id).toBeGreaterThan(10);
      expect(x.inputs.length, x.id).toBeGreaterThan(0);
      for (const input of x.inputs) {
        expect(input.from, `${x.id}: ${input.label}`).toBeDefined();
        if (input.from.kind === 'calculated') expect(e[input.from.metric], `${x.id} → ${input.from.metric}`).toBeDefined();
        if (input.from.kind === 'source') expect(input.from.source.url).toMatch(/^https:\/\//);
      }
    }
  });

  it('values match the engine result', () => {
    const { r, e } = explain();
    expect(e.surplus!.value).toBe(r.surplus);
    expect(e.housingPayment!.value).toBe(r.housing.total);
    expect(e.dti!.value).toBe(r.mortgage.dti);
    expect(e.timeToTarget!.value).toBe(r.timeline.monthsToTarget);
  });

  it('T9: every tax input shows its tax year and source', () => {
    const { e } = explain();
    for (const id of ['federalTax', 'ficaTax', 'stateTax'] as const) {
      const sourced = e[id]!.inputs.filter(i => i.from.kind === 'source');
      expect(sourced.length, id).toBeGreaterThan(0);
      for (const i of sourced) if (i.from.kind === 'source') expect(i.from.taxYear).toBe(2026);
    }
    expect(e.stateTax!.formula).toContain('TX has no state income tax');
    expect(e.stateTax!.value).toBe(0);
  });

  it('cites Zillow for the home value and calls it bottom tier, not a percentile', () => {
    const { e } = explain();
    const from = e.homeValue!.inputs[0].from;
    expect(from.kind === 'source' && from.source.url).toBe('https://www.zillow.com/research/data/');
    expect(e.homeValue!.notes.join(' ')).toContain('not a specific percentile');
  });

  it('states the monthly compounding simplification (spec 5.4)', () => {
    const { e } = explain();
    expect(e.timeToTarget!.notes.join(' ')).toContain('Monthly compounding is a simplification');
    expect(e.cashTargetAtGoal!.notes.join(' ')).toContain('Monthly compounding is a simplification');
  });

  it('credits defaults to their source and edits to the user', () => {
    const defaults = explain({ ...ANSWERS, housing: { ...ANSWERS.housing, appreciationPercent: 3.71, mortgageRatePercent: 6.23 } }).e;
    const appr = defaults.timeToTarget!.inputs.find(i => i.label === 'Yearly price growth')!.from;
    expect(appr.kind === 'source' && appr.derivation).toContain('last 5 years');
    const rate = defaults.principalAndInterest!.inputs.find(i => i.label.startsWith('Mortgage rate'))!.from;
    expect(rate.kind === 'source' && rate.source.name).toContain('Freddie Mac');
    expect(defaults.dti!.inputs.find(i => i.label === 'DTI limit')!.from.kind).toBe('assumption');

    const edited = explain({ ...ANSWERS, housing: { ...ANSWERS.housing, appreciationPercent: 6, mortgageRatePercent: 7, dtiLimitPercent: 40 } }).e;
    expect(edited.timeToTarget!.inputs.find(i => i.label === 'Yearly price growth')!.from).toEqual({ kind: 'answer', step: 'Housing target' });
    expect(edited.principalAndInterest!.inputs.find(i => i.label.startsWith('Mortgage rate'))!.from.kind).toBe('answer');
    expect(edited.dti!.inputs.find(i => i.label === 'DTI limit')!.from.kind).toBe('answer');
  });

  it('with a take-home override and no tax rules, shows the override and no tax lines', () => {
    const answers = { ...ANSWERS, income: { ...ANSWERS.income, useNetOverride: true, netMonthlyOverride: 3_000 } };
    const { e } = explain(answers, { ...DATA, taxRules: null, taxRulesMessage: 'State tax rules for CA in 2026 are coming soon.' });
    expect(e.federalTax).toBeUndefined();
    expect(e.netMonthly!.label).toContain('(yours)');
    expect(e.netMonthly!.notes).toEqual(['State tax rules for CA in 2026 are coming soon.']);
  });

  it('explains hourly income, other spending and unreachable timelines', () => {
    const { e } = explain({
      ...ANSWERS,
      income: { ...ANSWERS.income, kind: 'hourly', hourlyRate: 20, hoursPerWeek: 40, weeksPerYear: 52 },
      expenses: { ...ANSWERS.expenses, miscKind: 'percentOfNet', miscPercent: 15 },
      housing: { ...ANSWERS.housing, appreciationPercent: 8 },
    });
    expect(e.grossAnnual!.formula).toContain('hourly rate × hours per week × weeks per year');
    expect(e.misc!.formula).toContain('percent');
    expect(e.timeToTarget!.value).toBe('Not within 30 years');
    expect(e.timeToTarget!.notes.join(' ')).toContain('gap widens');
    expect(e.gap!.value).toBe('Housing Market Gap');
  });

  it('explains a structurally impossible budget and an already-reached goal', () => {
    const impossible = explain({ ...ANSWERS, expenses: { ...ANSWERS.expenses, housing: 3_000 } }).e;
    expect(impossible.surplus!.notes[0]).toContain('nothing to save');
    expect(impossible.timeToTarget!.value).toBe('Not possible with no surplus');
    expect(impossible.principalAndInterest!.notes[0]).toContain("today’s price");

    const reached = explain({ ...ANSWERS, savings: { currentSavings: 60_000, emergencyFundMonths: 1 } }).e;
    expect(reached.timeToTarget!.value).toBe('Already reached');
    expect(reached.emergencyFund!.notes[0]).toContain('already cover');
  });
});

describe('formatValue', () => {
  it('rounds only for display', () => {
    expect(formatValue(1234.567, 'currency')).toBe('$1,235');
    expect(formatValue(12.5, 'currency-cents')).toBe('$12.50');
    expect(formatValue(0.4002, 'percent')).toBe('40%');
    expect(formatValue(0.0623, 'rate')).toBe('6.23%');
    expect(formatValue(37, 'months')).toBe('3 years, 1 month');
    expect(formatValue(52, 'number')).toBe('52');
    expect(formatValue('PASS', 'text')).toBe('PASS');
    expect(formatValue(null, 'currency')).toBe('—');
  });
});
