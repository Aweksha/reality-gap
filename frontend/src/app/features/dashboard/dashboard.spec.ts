import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SessionStore } from '../../core/state/session-store';
import { Answers } from '../../core/state/answers';
import { HOUSTON, MORTGAGE_RATE, TAX_2026_TX } from '../../../testing/api-fixtures';
import { ANSWERS } from '../../../testing/answers-fixture';
import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  let fixture: ComponentFixture<Dashboard>;
  let store: SessionStore;

  function render(answers: Answers | null): string {
    if (answers) {
      store.saveAnswers(answers);
      store.saveData({ market: HOUSTON, taxRules: TAX_2026_TX, taxRulesMessage: null, mortgageRate: MORTGAGE_RATE });
      store.markComplete();
    }
    fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Dashboard], providers: [provideRouter([])] });
    store = TestBed.inject(SessionStore);
  });

  it('asks the user to answer the questions first', () => {
    expect(render(null)).toContain('Answer a few questions first');
  });

  it('shows the three sections and both gates separately (FR-DSH, FR-MTG-5)', () => {
    const text = render(ANSWERS);
    expect(text).toContain('to your down payment');
    for (const section of ['Your Reality', 'Housing Reality', 'Current Gap', 'Savings gate', 'Mortgage gate']) {
      expect(text).toContain(section);
    }
    expect(text).toContain('$180,000');
  });

  it('T2-style: explains a structurally impossible budget with the numbers', () => {
    const text = render({ ...ANSWERS, expenses: { ...ANSWERS.expenses, housing: 3_000 } });
    expect(text).toContain('use up all of your take-home pay');
    expect(text).toContain('not a budgeting problem');
    expect(text).toContain('Income Gap');
  });

  it('shows "already reached" when savings cover the target', () => {
    expect(render({ ...ANSWERS, savings: { currentSavings: 50_000, emergencyFundMonths: 1 } })).toContain(
      'already have enough saved',
    );
  });

  it('shows a mortgage gate FAIL separately from the savings gate (T5-style)', () => {
    const text = render({ ...ANSWERS, housing: { ...ANSWERS.housing, dtiLimitPercent: 20 } });
    expect(text).toContain('FAIL');
    expect(text).toContain('Mortgage Qualification Gap');
  });

  it('never states that the user will "qualify" (FE-9)', () => {
    for (const answers of [ANSWERS, { ...ANSWERS, housing: { ...ANSWERS.housing, dtiLimitPercent: 20 } }]) {
      TestBed.inject(SessionStore).startOver();
      expect(render(answers)).not.toMatch(/\bqualif(y|ies|ied)\b/i);
    }
  });

  it('Start over clears the answers (FE-10)', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    render(ANSWERS);
    fixture.componentInstance.startOver();
    expect(store.finished()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/questionnaire']);
  });

  it('gives every number on the page a "How we calculated this" panel (phase 5 gate)', () => {
    render(ANSWERS);
    const el: HTMLElement = fixture.nativeElement;
    const metrics = el.querySelectorAll('app-metric');
    const shown = Object.keys(fixture.componentInstance.explanations()).filter(id => id !== 'grossAnnual');
    expect(metrics.length).toBe(shown.length);
    for (const m of Array.from(metrics)) {
      expect(m.querySelector('button')!.textContent).toContain('How we calculated this');
    }
  });

  it('shows the savings chart when there is a timeline', () => {
    render(ANSWERS);
    expect(fixture.nativeElement.querySelector('app-savings-chart')).not.toBeNull();
  });

  it('updates results live when an assumption changes (FE-6)', () => {
    render(ANSWERS);
    const c = fixture.componentInstance;
    const before = c.ok()!.timeline.monthsToTarget!;
    c.assumptions.controls.downPaymentPercent.setValue(20);
    fixture.detectChanges();
    expect(c.ok()!.timeline.monthsToTarget!).toBeGreaterThan(before);
    expect(store.answers().housing!.downPaymentPercent).toBe(20);

    c.assumptions.controls.dtiLimitPercent.setValue(20);
    fixture.detectChanges();
    expect(c.ok()!.mortgage.passes).toBe(false);
  });

  it('keeps the last valid result while an assumption is invalid', () => {
    render(ANSWERS);
    const c = fixture.componentInstance;
    const before = c.ok()!.mortgage.dtiLimit;
    c.assumptions.controls.dtiLimitPercent.setValue(500);
    fixture.detectChanges();
    expect(c.ok()!.mortgage.dtiLimit).toBe(before);
    expect(fixture.nativeElement.textContent).toContain("Debt-to-income limit can't be more than 100%.");
  });
});
