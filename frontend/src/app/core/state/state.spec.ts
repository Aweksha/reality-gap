import { TestBed } from '@angular/core/testing';
import { AbstractControl, FormControl } from '@angular/forms';
import { runAffordability } from '../../engine';
import { HOUSTON, MORTGAGE_RATE, TAX_2026_TX } from '../../../testing/api-fixtures';
import { ANSWERS } from '../../../testing/answers-fixture';
import { errorMessage, numberField, requiredChoice } from '../forms/validators';
import { formatMonths } from '../explain/format';
import { SessionStore } from './session-store';
import { isStale } from './staleness';
import { toEngineInput } from './to-engine-input';

const DATA = { market: HOUSTON, taxRules: TAX_2026_TX, taxRulesMessage: null, mortgageRate: MORTGAGE_RATE };

describe('toEngineInput', () => {
  it('converts percents to fractions and uses the market price', () => {
    const input = toEngineInput(ANSWERS, DATA);
    expect(input.homePrice).toBe(180_000);
    expect(input.downPaymentPct).toBe(0.05);
    expect(input.annualMortgageRate).toBeCloseTo(0.0623, 10);
    expect(input.dtiLimit).toBe(0.43);
    expect(input.netMonthlyOverride).toBeUndefined();
    expect(input.misc).toEqual({ kind: 'none' });
  });

  it('T8 end to end: Texas, $45,000 salary → state tax $0 and a result', () => {
    const r = runAffordability(toEngineInput(ANSWERS, DATA));
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.net!.state).toBe(0);
    expect(r.netMonthly).toBeCloseTo(38_337.5 / 12, 9);
    expect(r.timeline.status).toBe('reached');
  });

  it('maps hourly income, the override and misc options', () => {
    const input = toEngineInput(
      {
        ...ANSWERS,
        income: { ...ANSWERS.income, kind: 'hourly', hourlyRate: 20, hoursPerWeek: 40, useNetOverride: true, netMonthlyOverride: 2_800 },
        expenses: { ...ANSWERS.expenses, miscKind: 'percentOfNet', miscPercent: 5 },
      },
      { ...DATA, taxRules: null },
    );
    expect(input.income).toEqual({ kind: 'hourly', hourlyRate: 20, hoursPerWeek: 40, weeksPerYear: 52 });
    expect(input.netMonthlyOverride).toBe(2_800);
    expect(input.taxRules).toBeUndefined();
    expect(input.misc).toEqual({ kind: 'percentOfNet', percent: 0.05 });
    expect(toEngineInput({ ...ANSWERS, expenses: { ...ANSWERS.expenses, miscKind: 'fixed', miscAmount: 90 } }, DATA).misc)
      .toEqual({ kind: 'fixed', amount: 90 });
  });
});

describe('SessionStore (FE-3, FE-10)', () => {
  it('keeps answers in memory and clears them on start over', () => {
    const store = TestBed.inject(SessionStore);
    store.saveAnswers({ debt: { monthlyNonHousingDebt: 300 } });
    store.saveData({ market: HOUSTON });
    expect(store.finished()).toBeNull();

    store.markComplete();
    expect(store.finished()?.answers.debt.monthlyNonHousingDebt).toBe(300);

    store.startOver();
    expect(store.answers()).toEqual({});
    expect(store.data()).toEqual({});
    expect(store.finished()).toBeNull();
  });

  it('never writes to localStorage, sessionStorage or cookies', () => {
    const store = TestBed.inject(SessionStore);
    store.saveAnswers(ANSWERS);
    store.markComplete();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe('');
  });
});

describe('validators (FE-2)', () => {
  const check = (validator: ReturnType<typeof numberField>, value: unknown) =>
    validator(new FormControl(value) as AbstractControl);

  it('gives plain-language reasons', () => {
    const v = numberField('Hours per week', { max: 168, unit: ' hours' });
    expect(check(v, null)).toEqual({ message: 'Enter hours per week. Use 0 if none.' });
    expect(check(v, -1)).toEqual({ message: "Hours per week can't be negative." });
    expect(check(v, 200)).toEqual({ message: "Hours per week can't be more than 168 hours." });
    expect(check(v, NaN)).toEqual({ message: 'Enter a number for hours per week.' });
    expect(check(v, 40)).toBeNull();
    expect(check(numberField('Growth', { min: -20, max: 30, unit: '%' }), -25)).toEqual({ message: 'Growth must be at least -20%.' });
    expect(check(numberField('Optional', { max: 1, required: false }), null)).toBeNull();
  });

  it('shows a message only once the field was touched', () => {
    const c = new FormControl('', requiredChoice('Choose a state.'));
    expect(errorMessage(c)).toBeNull();
    c.markAsTouched();
    expect(errorMessage(c)).toBe('Choose a state.');
  });
});

describe('isStale (spec 6)', () => {
  const today = new Date('2026-12-11T12:00:00');
  it('flags data older than its refresh window', () => {
    expect(isStale(HOUSTON.source, today)).toBe(false);
    expect(isStale({ ...HOUSTON.source, observation_date: '2026-09-30' }, today)).toBe(true);
    expect(isStale(MORTGAGE_RATE.source, today)).toBe(false);
    expect(isStale({ ...MORTGAGE_RATE.source, observation_date: '2026-11-01' }, today)).toBe(true);
    expect(isStale(TAX_2026_TX.state.source, today)).toBe(false);
  });
});

describe('formatMonths', () => {
  it('formats months', () => {
    expect(formatMonths(37)).toBe('3 years, 1 month');
    expect(formatMonths(24)).toBe('2 years');
    expect(formatMonths(5)).toBe('5 months');
    expect(formatMonths(0)).toBe('now');
  });
});
