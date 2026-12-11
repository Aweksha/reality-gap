import { Component, DestroyRef, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Check, LucideAngularModule, MapPin, Pencil, RotateCcw, X } from 'lucide-angular';
import { AffordabilityOk, GAP_NAMES, MetricId, explainResult } from '../../core/explain/explain';
import { formatMonths, formatValue } from '../../core/explain/format';
import { errorMessage, numberField } from '../../core/forms/validators';
import { HousingAnswers } from '../../core/state/answers';
import { DOWN_PAYMENT_OPTIONS } from '../../core/state/defaults';
import { SessionStore } from '../../core/state/session-store';
import { toEngineInput } from '../../core/state/to-engine-input';
import { GapClassification, runAffordability } from '../../engine';
import { Metric } from '../../shared/components/metric/metric';
import { SavingsChart } from './savings-chart/savings-chart';

const GAP_MEANINGS: Record<GapClassification, string> = {
  'income-gap': 'Income after essentials and debt is too small to reach the down payment within 30 years.',
  'housing-market-gap': 'Home prices in this market are rising at least as fast as you can save.',
  'mortgage-qualification-gap':
    'You may reach the down payment, but the estimated payment is above the debt-to-income limit.',
  'achievable-path': 'On these estimates, both the down payment and the monthly payment look reachable.',
};

/** Results (step 7): three sections, both gates, a calculation panel on every number. */
@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, ReactiveFormsModule, LucideAngularModule, Metric, SavingsChart],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  private readonly store = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly formatMonths = formatMonths;
  readonly Check = Check;
  readonly X = X;
  readonly MapPin = MapPin;
  readonly Pencil = Pencil;
  readonly RotateCcw = RotateCcw;
  readonly money = (v: number) => formatValue(v, 'currency');
  readonly errorMessage = errorMessage;
  readonly downPaymentOptions = DOWN_PAYMENT_OPTIONS;
  readonly finished = this.store.finished;

  readonly result = computed(() => {
    const f = this.finished();
    return f ? runAffordability(toEngineInput(f.answers, f.data)) : null;
  });

  readonly ok = computed<AffordabilityOk | null>(() => {
    const r = this.result();
    return r?.ok ? r : null;
  });

  readonly explanations = computed(() => {
    const r = this.ok();
    const f = this.finished();
    return r && f ? explainResult(r, f.answers, f.data) : {};
  });

  readonly gapName = computed(() => (this.ok() ? GAP_NAMES[this.ok()!.classification] : ''));
  readonly gapMeaning = computed(() => (this.ok() ? GAP_MEANINGS[this.ok()!.classification] : ''));
  readonly savingsGatePassed = computed(() => {
    const s = this.ok()?.timeline.status;
    return s === 'reached' || s === 'already-reached';
  });
  readonly market = computed(() => this.finished()?.data.market ?? null);

  /** FE-6: assumptions the user can change here; results update as they type. */
  readonly assumptions = this.fb.group({
    downPaymentPercent: this.fb.control<HousingAnswers['downPaymentPercent']>(5),
    appreciationPercent: this.fb.control<number | null>(null, numberField('Yearly price growth', { min: -20, max: 30, unit: '%' })),
    mortgageRatePercent: this.fb.control<number | null>(null, numberField('Mortgage rate', { max: 25, unit: '%' })),
    dtiLimitPercent: this.fb.control<number | null>(null, numberField('Debt-to-income limit', { min: 1, max: 100, unit: '%' })),
  });

  constructor() {
    const housing = this.finished()?.answers.housing;
    if (housing) this.assumptions.patchValue(housing, { emitEvent: false });

    this.assumptions.valueChanges.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(() => {
      // Never compute from an invalid value: keep the last valid result until it's fixed.
      if (this.assumptions.invalid) {
        this.assumptions.markAllAsTouched();
        return;
      }
      const current = this.store.answers().housing;
      if (current) this.store.saveAnswers({ housing: { ...current, ...this.assumptions.getRawValue() } });
    });
  }

  m(id: MetricId) {
    return this.explanations()[id];
  }

  startOver(): void {
    this.store.startOver();
    this.router.navigate(['/questionnaire']);
  }
}
