import { TestBed } from '@angular/core/testing';
import { SavingsChart, niceStep } from './savings-chart';
import { simulateTimeline } from '../../../engine';

const T1 = simulateTimeline({
  monthlySurplus: 500,
  currentSavings: 0,
  emergencyFundTarget: 2_200,
  homePrice: 200_000,
  downPaymentPct: 0.05,
  closingCostPct: 0.03,
  annualAppreciation: 0.03,
});

describe('niceStep', () => {
  it('rounds to 1, 2 or 5 × 10^k', () => {
    expect(niceStep(18_200, 4)).toBe(5_000);
    expect(niceStep(100, 4)).toBe(50);
    expect(niceStep(7, 4)).toBe(2);
    expect(niceStep(0, 4)).toBe(1);
  });
});

describe('SavingsChart (FR-DSH-5)', () => {
  function render(series = T1.series, monthsToTarget: number | null = T1.monthsToTarget) {
    const fixture = TestBed.createComponent(SavingsChart);
    fixture.componentRef.setInput('series', series);
    fixture.componentRef.setInput('monthsToTarget', monthsToTarget);
    fixture.detectChanges();
    return fixture;
  }

  it('draws both lines, a legend and a goal marker', () => {
    const el: HTMLElement = render().nativeElement;
    expect(el.querySelector('path.line--savings')!.getAttribute('d')!.startsWith('M')).toBe(true);
    expect(el.querySelector('path.line--target')).not.toBeNull();
    expect(el.querySelector('.legend')!.textContent).toContain('Cash needed');
    expect(el.querySelector('circle.goal')).not.toBeNull();
  });

  it('has a text summary for screen readers', () => {
    const plot: HTMLElement = render().nativeElement.querySelector('.plot');
    expect(plot.getAttribute('aria-label')).toContain(`after ${Math.floor(T1.monthsToTarget! / 12)} years`);
    expect(plot.getAttribute('tabindex')).toBe('0');
  });

  it('reads values month by month with the keyboard', () => {
    const fixture = render();
    const plot: HTMLElement = fixture.nativeElement.querySelector('.plot');
    plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.hover()).toBe(T1.series.length - 1);
    expect(fixture.nativeElement.querySelector('.tooltip').textContent).toContain('cash needed');

    plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true }));
    plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.hover()).toBe(0);
    expect(fixture.nativeElement.querySelector('.tooltip').textContent).toContain('Today');
  });

  it('offers a yearly table view ending at the last month', () => {
    const rows = render().nativeElement.querySelectorAll('.table-view tbody tr');
    expect(rows.length).toBe(Math.floor((T1.series.length - 1) / 12) + 2);
    expect(rows[0].textContent).toContain('Today');
  });

  it('nudges end labels apart when the lines finish close together', () => {
    const c = render().componentInstance;
    const { ySave, yTarget } = c.endLabels();
    expect(Math.abs(ySave - yTarget)).toBeGreaterThanOrEqual(16);
  });

  it('uses month ticks for short timelines and drops end labels on narrow screens', () => {
    const fixture = render(T1.series.slice(0, 10), null);
    expect(fixture.componentInstance.xTicks().map(t => t.label)).toEqual(['Now', '3 mo', '6 mo', '9 mo']);
    expect(fixture.componentInstance.summary()).toContain('After 9 months');
    fixture.componentInstance.width.set(320);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.end-label')).toBeNull();
  });
});
