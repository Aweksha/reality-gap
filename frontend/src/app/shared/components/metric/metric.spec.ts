import { TestBed } from '@angular/core/testing';
import { Metric } from './metric';
import { Explanation } from '../../../core/explain/explain';
import { TAX_2026_TX } from '../../../../testing/api-fixtures';

const FEDERAL: Explanation = {
  id: 'federalTax',
  label: 'Federal income tax, yearly',
  value: 3220,
  format: 'currency',
  formula: 'Taxable income = gross yearly income − standard deduction.',
  inputs: [
    { label: 'Gross yearly income', value: 45000, format: 'currency', from: { kind: 'calculated', metric: 'grossAnnual' } },
    {
      label: 'Standard deduction (single)',
      value: 16100,
      format: 'currency',
      from: { kind: 'source', source: TAX_2026_TX.federal.source, taxYear: 2026 },
    },
  ],
  notes: ['Assumes a single filer.'],
};

describe('Metric', () => {
  function render(explanation = FEDERAL) {
    const fixture = TestBed.createComponent(Metric);
    fixture.componentRef.setInput('explanation', explanation);
    fixture.componentRef.setInput('all', { grossAnnual: { ...FEDERAL, id: 'grossAnnual', label: 'Gross income, yearly' } });
    fixture.detectChanges();
    return fixture;
  }

  it('shows the value with a closed calculation panel', () => {
    const fixture = render();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('$3,220');
    const button = el.querySelector('button')!;
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('How we calculated this: Federal income tax, yearly');
    expect(button.textContent).toContain('How we calculated this');
    expect(el.querySelector('.metric__panel')).toBeNull();
  });

  it('opens a panel with formula, inputs, source, dates and tax year (FR-DSH-4, T9)', () => {
    const fixture = render();
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector('button')!.click();
    fixture.detectChanges();

    const button = el.querySelector('button')!;
    const panel = el.querySelector('.metric__panel')!;
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.textContent).toContain('Taxable income = gross yearly income');
    expect(panel.textContent).toContain('$16,100');
    expect(panel.textContent).toContain('Calculated: Gross income, yearly');
    expect(panel.textContent).toContain('tax year 2026');
    expect(panel.textContent).toContain('data as of Jan 1, 2026');
    expect(panel.textContent).toContain('Assumes a single filer.');
    expect(panel.querySelector('a')!.getAttribute('href')).toBe('https://www.irs.gov/pub/irs-drop/rp-25-32.pdf');
  });

  it('labels stale data next to the number', () => {
    const stale = {
      ...FEDERAL,
      inputs: [{ ...FEDERAL.inputs[1], from: { kind: 'source' as const, source: { ...TAX_2026_TX.federal.source, observation_date: '2020-01-01' } } }],
    };
    expect(render(stale).nativeElement.textContent).toContain('Data may be out of date');
  });

  it('describes answers, assumptions and derived inputs', () => {
    const fixture = render();
    const c = fixture.componentInstance;
    expect(c.provenance({ kind: 'answer', step: 'Debt' })).toBe('Your answer (Debt)');
    expect(c.provenance({ kind: 'assumption', note: 'Default 3%.' })).toBe('Assumption: Default 3%.');
    expect(c.provenance({ kind: 'derived', note: 'Price × rate ÷ 12' })).toBe('Price × rate ÷ 12');
    expect(c.provenance({ kind: 'calculated', metric: 'dti' })).toBe('Calculated: see above');
  });
});
