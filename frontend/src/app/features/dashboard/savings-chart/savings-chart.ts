import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { TimelinePoint } from '../../../engine';
import { formatMonths, formatValue } from '../../../core/explain/format';

const PAD = { top: 16, right: 104, bottom: 32, left: 56 };
const NARROW = 440;
const HEIGHT = 280;

const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** A "nice" step (1, 2 or 5 × 10^k) that splits `range` into about `count` parts. */
export function niceStep(range: number, count: number): number {
  if (range <= 0) return 1;
  const raw = range / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
}

/** FR-DSH-5: down payment savings against the rising cash target. */
@Component({
  selector: 'app-savings-chart',
  templateUrl: './savings-chart.html',
  styleUrl: './savings-chart.scss',
})
export class SavingsChart {
  readonly series = input.required<TimelinePoint[]>();
  readonly monthsToTarget = input<number | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly width = signal(640);
  readonly hover = signal<number | null>(null);
  readonly formatMonths = formatMonths;
  readonly money = (v: number) => formatValue(v, 'currency');

  readonly narrow = computed(() => this.width() < NARROW);
  readonly pad = computed(() => ({ ...PAD, right: this.narrow() ? 12 : PAD.right, left: this.narrow() ? 48 : PAD.left }));
  readonly height = HEIGHT;
  readonly innerW = computed(() => Math.max(10, this.width() - this.pad().left - this.pad().right));
  readonly innerH = HEIGHT - PAD.top - PAD.bottom;
  readonly maxMonth = computed(() => Math.max(1, this.series().length - 1));

  readonly yMax = computed(() => {
    const peak = Math.max(...this.series().map(p => Math.max(p.cashTarget, p.downPaymentFund)), 1);
    const step = niceStep(peak, 4);
    return Math.ceil((peak * 1.02) / step) * step;
  });

  readonly yTicks = computed(() => {
    const step = niceStep(this.yMax(), 4);
    const ticks: number[] = [];
    for (let v = 0; v <= this.yMax() + 1e-9; v += step) ticks.push(v);
    return ticks;
  });

  readonly xTicks = computed(() => {
    const max = this.maxMonth();
    if (max <= 24) {
      const step = max <= 12 ? 3 : 6;
      return range(0, max, step).map(m => ({ m, label: m === 0 ? 'Now' : m % 12 === 0 ? `${m / 12} yr` : `${m} mo` }));
    }
    const yearStep = niceStep(max / 12, this.narrow() ? 3 : 6);
    return range(0, max, Math.max(12, Math.round(yearStep) * 12)).map(m => ({ m, label: m === 0 ? 'Now' : `${m / 12} yr` }));
  });

  x = (month: number) => this.pad().left + (month / this.maxMonth()) * this.innerW();
  y = (value: number) => PAD.top + this.innerH - (value / this.yMax()) * this.innerH;

  readonly savingsPath = computed(() => this.path(p => p.downPaymentFund));
  readonly targetPath = computed(() => this.path(p => p.cashTarget));

  /** End labels, nudged apart so they never overlap. */
  readonly endLabels = computed(() => {
    const last = this.series()[this.series().length - 1];
    let ySave = this.y(last.downPaymentFund);
    let yTarget = this.y(last.cashTarget);
    const gap = 16;
    if (Math.abs(ySave - yTarget) < gap) {
      const mid = (ySave + yTarget) / 2;
      const saveAbove = last.downPaymentFund >= last.cashTarget;
      ySave = mid + (saveAbove ? -gap / 2 : gap / 2);
      yTarget = mid + (saveAbove ? gap / 2 : -gap / 2);
    }
    return { x: this.x(this.maxMonth()) + 8, ySave, yTarget };
  });

  readonly goal = computed(() => {
    const m = this.monthsToTarget();
    const p = m !== null ? this.series()[m] : undefined;
    return p && m! > 0 ? { x: this.x(m!), y: this.y(p.downPaymentFund) } : null;
  });

  readonly hoverPoint = computed(() => {
    const m = this.hover();
    return m === null ? null : { month: m, point: this.series()[m] };
  });

  /** Table view: yearly rows plus the final month. */
  readonly tableRows = computed(() => {
    const s = this.series();
    const months = range(0, s.length - 1, 12);
    if (months[months.length - 1] !== s.length - 1) months.push(s.length - 1);
    return months.map(m => s[m]);
  });

  readonly summary = computed(() => {
    const s = this.series();
    const last = s[s.length - 1];
    const m = this.monthsToTarget();
    return m !== null
      ? `Savings for the down payment reach the cash needed, ${this.money(last.cashTarget)}, after ${formatMonths(m)}.`
      : `After ${formatMonths(s.length - 1)}, savings for the down payment are ${this.money(last.downPaymentFund)} against ${this.money(last.cashTarget)} needed.`;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.host.nativeElement;
      const observer = new ResizeObserver(entries => {
        const w = Math.round(entries[0].contentRect.width);
        if (w > 0) this.width.set(w);
      });
      observer.observe(el);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  tickLabel(v: number): string {
    return compactUsd.format(v);
  }

  onPointer(event: PointerEvent): void {
    const svg = (event.currentTarget as SVGElement).ownerSVGElement ?? (event.currentTarget as SVGSVGElement);
    const box = svg.getBoundingClientRect();
    const px = event.clientX - box.left;
    const month = Math.round(((px - this.pad().left) / this.innerW()) * this.maxMonth());
    this.hover.set(Math.min(this.maxMonth(), Math.max(0, month)));
  }

  onKey(event: KeyboardEvent): void {
    const step = event.shiftKey ? 12 : 1;
    const current = this.hover() ?? 0;
    const moves: Record<string, number> = {
      ArrowRight: current + step,
      ArrowLeft: current - step,
      Home: 0,
      End: this.maxMonth(),
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    this.hover.set(Math.min(this.maxMonth(), Math.max(0, moves[event.key])));
  }

  tooltipLeft(): number {
    const p = this.hoverPoint();
    if (!p) return 0;
    const x = this.x(p.month);
    return Math.min(Math.max(x - 90, 0), this.width() - 180);
  }

  private path(value: (p: TimelinePoint) => number): string {
    return this.series()
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${this.x(p.month).toFixed(1)},${this.y(value(p)).toFixed(1)}`)
      .join('');
  }
}

function range(start: number, end: number, step: number): number[] {
  const out: number[] = [];
  for (let v = start; v <= end; v += step) out.push(v);
  return out;
}
