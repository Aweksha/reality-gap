import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidatorFn } from '@angular/forms';
import { Router } from '@angular/router';
import { ArrowLeft, ArrowRight, Check, LockKeyhole, LucideAngularModule, MapPin, RotateCcw } from 'lucide-angular';
import { distinctUntilChanged, forkJoin, map, merge } from 'rxjs';

import { MarketSummary } from '../../core/api/api-types';
import { PublicDataService, apiErrorMessage, toEngineTaxRules } from '../../core/api/public-data';
import { errorMessage, numberField, requiredChoice } from '../../core/forms/validators';
import { Answers } from '../../core/state/answers';
import { DOWN_PAYMENT_OPTIONS, EMERGENCY_FUND_OPTIONS, SPEC_DEFAULTS } from '../../core/state/defaults';
import { SessionStore } from '../../core/state/session-store';
import { isStale } from '../../core/state/staleness';
import { toIncomeInput } from '../../core/state/to-engine-input';
import { US_STATES, stateName } from '../../core/state/us-states';
import {
  DEFAULT_INCOME_LIMITS,
  emergencyFundTarget,
  grossAnnualIncome,
  netIncome,
  totalEssentials,
  trailingAnnualizedAppreciation,
  validateIncome,
} from '../../engine';

type LoadState = 'idle' | 'loading' | 'error';

/** One sentence per step on why we ask (FE-4). Results are step 7, on the dashboard. */
const STEPS = [
  {
    key: 'location',
    title: 'Where do you want to buy?',
    why: 'Home prices and state taxes depend on where you live, so we match your city to a housing market.',
  },
  {
    key: 'income',
    title: 'What do you earn?',
    why: 'Your pay before taxes lets us estimate your take-home pay, so you do not have to guess it.',
  },
  {
    key: 'expenses',
    title: 'What do essentials cost you each month?',
    why: 'Essential costs come out of your pay first, so they decide how much you can save.',
  },
  {
    key: 'debt',
    title: 'What do you pay toward debt each month?',
    why: 'Lenders count debt payments against your income when they look at a mortgage, and so do we.',
  },
  {
    key: 'savings',
    title: 'What have you saved so far?',
    why: 'An emergency cushion comes first; only savings beyond it count toward a down payment.',
  },
  {
    key: 'housing',
    title: 'Set your home target',
    why: 'These assumptions turn a home price into the cash you need and an estimated monthly payment.',
  },
] as const;

const MONTHLY_MAX = 1_000_000;

const EXPENSE_FIELDS = [
  { key: 'housing', label: 'Housing', hint: 'Rent and renters insurance' },
  { key: 'utilities', label: 'Utilities', hint: 'Electric, gas, water, internet, phone' },
  { key: 'food', label: 'Food', hint: 'Groceries and basic meals' },
  { key: 'transportation', label: 'Transportation', hint: 'Gas, car insurance, transit, upkeep' },
  { key: 'healthcare', label: 'Healthcare', hint: 'Premiums and regular out-of-pocket costs' },
] as const;

@Component({
  selector: 'app-questionnaire',
  imports: [ReactiveFormsModule, LucideAngularModule, CurrencyPipe, DatePipe, DecimalPipe],
  templateUrl: './questionnaire.html',
  styleUrl: './questionnaire.scss',
})
export class Questionnaire {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly store = inject(SessionStore);
  private readonly api = inject(PublicDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  readonly ArrowLeft = ArrowLeft;
  readonly ArrowRight = ArrowRight;
  readonly RotateCcw = RotateCcw;
  readonly Check = Check;
  readonly MapPin = MapPin;
  readonly LockKeyhole = LockKeyhole;

  /** Short names for the step tracker, results included (FE-1). */
  readonly stepLabels = ['Location', 'Income', 'Expenses', 'Debt', 'Savings', 'Home', 'Results'];

  readonly steps = STEPS;
  /** Six questionnaire steps plus the results. */
  readonly totalSteps = STEPS.length + 1;
  readonly states = US_STATES;
  readonly expenseFields = EXPENSE_FIELDS;
  readonly efOptions = EMERGENCY_FUND_OPTIONS;
  readonly downPaymentOptions = DOWN_PAYMENT_OPTIONS;
  readonly errorMessage = errorMessage;
  readonly stateName = stateName;
  readonly isStale = isStale;
  readonly taxYear = new Date().getFullYear();

  readonly currentStep = signal(0);
  readonly progress = computed(() => ((this.currentStep() + 1) / this.totalSteps) * 100);

  // Location data
  readonly markets = signal<MarketSummary[] | null>(null);
  readonly marketsState = signal<LoadState>('idle');
  readonly citySearch = signal('');
  readonly taxRulesMessage = signal<string | null>(null);

  // Continue can wait on the API (location → market detail; savings → mortgage rate).
  readonly continueState = signal<LoadState>('idle');
  readonly stepMessage = signal<string | null>(null);
  readonly rateNote = signal<string | null>(null);

  readonly data = this.store.data;

  readonly form = this.fb.group({
    location: this.fb.group({
      state: ['', requiredChoice('Choose a state.')],
      marketId: ['', requiredChoice('Choose a city from the list.')],
    }),
    income: this.fb.group({
      kind: this.fb.control<'salaried' | 'hourly'>('salaried'),
      annualSalary: this.fb.control<number | null>(null),
      hourlyRate: this.fb.control<number | null>(null),
      hoursPerWeek: this.fb.control<number | null>(null),
      weeksPerYear: this.fb.control<number | null>(SPEC_DEFAULTS.weeksPerYear),
      useNetOverride: false,
      netMonthlyOverride: this.fb.control<number | null>(null),
    }),
    expenses: this.fb.group({
      housing: this.money('Housing'),
      utilities: this.money('Utilities'),
      food: this.money('Food'),
      transportation: this.money('Transportation'),
      healthcare: this.money('Healthcare'),
      miscKind: this.fb.control<'none' | 'percentOfNet' | 'fixed'>('none'),
      miscPercent: this.fb.control<number | null>(null),
      miscAmount: this.fb.control<number | null>(null),
    }),
    debt: this.fb.group({
      monthlyNonHousingDebt: this.money('Monthly debt payments'),
    }),
    savings: this.fb.group({
      currentSavings: this.fb.control<number | null>(null, numberField('Current savings', { max: 100_000_000 })),
      emergencyFundMonths: this.fb.control<1 | 3 | 6>(SPEC_DEFAULTS.emergencyFundMonths),
    }),
    housing: this.fb.group({
      downPaymentPercent: this.fb.control<3 | 5 | 10 | 20>(SPEC_DEFAULTS.downPaymentPercent),
      appreciationPercent: this.fb.control<number | null>(
        null,
        numberField('Yearly price growth', { min: -20, max: 30, unit: '%' }),
      ),
      closingCostPercent: this.fb.control<number | null>(
        SPEC_DEFAULTS.closingCostPercent,
        numberField('Closing costs', { max: 10, unit: '%' }),
      ),
      mortgageRatePercent: this.fb.control<number | null>(
        null,
        numberField('Mortgage rate', { max: 25, unit: '%' }),
      ),
      propertyTaxRatePercent: this.fb.control<number | null>(
        null,
        numberField('Property tax rate', { max: 10, unit: '%' }),
      ),
      annualInsurance: this.fb.control<number | null>(
        null,
        numberField('Yearly home insurance', { max: 100_000 }),
      ),
      dtiLimitPercent: this.fb.control<number | null>(
        SPEC_DEFAULTS.dtiLimitPercent,
        numberField('Debt-to-income limit', { min: 1, max: 100, unit: '%' }),
      ),
    }),
  });

  private readonly value = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  readonly filteredMarkets = computed(() => {
    const term = this.citySearch().trim().toLowerCase();
    const all = this.markets() ?? [];
    return term ? all.filter(m => m.name.toLowerCase().includes(term)) : all;
  });

  readonly selectedMarket = computed(() => {
    const id = this.value().location.marketId;
    return this.markets()?.find(m => m.market_id === id) ?? null;
  });

  /** FR-INC-5: gross annual income as the user types. */
  readonly grossAnnual = computed(() => {
    const income = toIncomeInput(this.value().income);
    return validateIncome(income).length === 0 ? grossAnnualIncome(income) : null;
  });

  /** FR-TAX-5: estimated taxes and take-home pay. */
  readonly taxEstimate = computed(() => {
    const rules = this.data().taxRules;
    const gross = this.grossAnnual();
    return rules && gross !== null ? netIncome(gross, toEngineTaxRules(rules)) : null;
  });

  /** FR-EXP-4: running total of essentials. */
  readonly essentialsTotal = computed(() => {
    const e = this.value().expenses;
    return totalEssentials({
      housing: e.housing ?? 0,
      utilities: e.utilities ?? 0,
      food: e.food ?? 0,
      transportation: e.transportation ?? 0,
      healthcare: e.healthcare ?? 0,
    });
  });

  readonly emergencyTarget = computed(() =>
    emergencyFundTarget(this.essentialsTotal(), this.value().savings.emergencyFundMonths),
  );

  readonly emergencyGap = computed(() =>
    Math.max(0, this.emergencyTarget() - (this.value().savings.currentSavings ?? 0)),
  );

  readonly defaultAppreciation = computed(() => {
    const market = this.data().market;
    return market ? trailingAnnualizedAppreciation(market.history) : null;
  });

  constructor() {
    this.restoreAnswers();
    this.syncConditionalValidators();

    const { income, expenses } = this.form.controls;
    merge(income.controls.kind.valueChanges, income.controls.useNetOverride.valueChanges, expenses.controls.miscKind.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncConditionalValidators());

    this.form.controls.location.controls.state.valueChanges
      .pipe(distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(state => {
        this.form.controls.location.controls.marketId.reset('');
        this.citySearch.set('');
        this.loadStateData(state);
      });
  }

  // ---- Navigation ---------------------------------------------------------

  next(): void {
    const step = this.currentStep();
    const group = this.groupAt(step);
    this.stepMessage.set(null);

    if (group.invalid || !this.extraStepChecks(step)) {
      group.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }
    this.store.saveAnswers({ [STEPS[step].key]: group.getRawValue() } as Partial<Answers>);

    if (step === 0) return this.confirmMarket();
    if (step === STEPS.length - 2) return this.prepareHousingStep();
    if (step === STEPS.length - 1) return this.finish();
    this.goTo(step + 1);
  }

  back(): void {
    this.stepMessage.set(null);
    this.continueState.set('idle');
    if (this.currentStep() > 0) this.goTo(this.currentStep() - 1);
  }

  /** FE-10: clears every answer and starts again. */
  startOver(): void {
    this.store.startOver();
    this.form.reset();
    this.markets.set(null);
    this.marketsState.set('idle');
    this.taxRulesMessage.set(null);
    this.rateNote.set(null);
    this.stepMessage.set(null);
    this.continueState.set('idle');
    this.syncConditionalValidators();
    this.goTo(0);
  }

  retryMarkets(): void {
    this.loadStateData(this.form.controls.location.controls.state.value);
  }

  onCitySearch(event: Event): void {
    this.citySearch.set((event.target as HTMLInputElement).value);
  }

  control(path: string): AbstractControl {
    return this.form.get(path)!;
  }

  // ---- Step logic ---------------------------------------------------------

  private extraStepChecks(step: number): boolean {
    if (STEPS[step].key !== 'income') return true;
    const errors = validateIncome(toIncomeInput(this.form.controls.income.getRawValue()), DEFAULT_INCOME_LIMITS);
    const zero = errors.find(e => e.field === 'income');
    if (zero) this.stepMessage.set(zero.message);
    return !zero;
  }

  /** Location → fetch the matched market; missing data stops here (NFR-6). */
  private confirmMarket(): void {
    const { state, marketId } = this.form.controls.location.getRawValue();
    this.continueState.set('loading');
    forkJoin({
      market: this.api.getMarket(marketId),
      tax: this.api.getTaxRules(this.taxYear, state),
    }).subscribe({
      next: ({ market, tax }) => {
        this.continueState.set('idle');
        if (!market.found) {
          this.stepMessage.set(
            `We don't have housing data for ${this.selectedMarket()?.name ?? 'this city'} right now. Choose another city.`,
          );
          return;
        }
        this.store.saveData({
          market: market.value,
          taxRules: tax.found ? tax.value : null,
          taxRulesMessage: tax.found ? null : tax.message,
        });
        this.taxRulesMessage.set(tax.found ? null : tax.message);
        if (!tax.found) this.form.controls.income.controls.useNetOverride.setValue(true);
        this.syncConditionalValidators();
        this.goTo(1);
      },
      error: () => {
        this.continueState.set('error');
        this.stepMessage.set(apiErrorMessage());
      },
    });
  }

  /** Savings → housing: fill market-based defaults the user can change (FR-HSG-4). */
  private prepareHousingStep(): void {
    const housing = this.form.controls.housing.controls;
    const appreciation = this.defaultAppreciation();
    if (housing.appreciationPercent.value === null && appreciation !== null) {
      housing.appreciationPercent.setValue(round(appreciation * 100, 2));
    }
    this.continueState.set('loading');
    this.api.getMortgageRate().subscribe({
      next: rate => {
        this.continueState.set('idle');
        this.store.saveData({ mortgageRate: rate.found ? rate.value : null });
        if (rate.found && housing.mortgageRatePercent.value === null) {
          housing.mortgageRatePercent.setValue(round(rate.value.rate * 100, 3));
        }
        this.rateNote.set(rate.found ? null : 'No current mortgage rate is available. Enter the rate you expect.');
        this.goTo(STEPS.length - 1);
      },
      error: () => {
        // Not fatal: the user can type a rate.
        this.continueState.set('idle');
        this.store.saveData({ mortgageRate: null });
        this.rateNote.set("We couldn't load the current mortgage rate. Enter the rate you expect.");
        this.goTo(STEPS.length - 1);
      },
    });
  }

  private finish(): void {
    this.store.saveAnswers(this.form.getRawValue() as Answers);
    this.store.markComplete();
    this.router.navigate(['/dashboard']);
  }

  private loadStateData(state: string): void {
    this.markets.set(null);
    this.taxRulesMessage.set(null);
    if (!state) {
      this.marketsState.set('idle');
      return;
    }
    this.marketsState.set('loading');
    forkJoin({
      markets: this.api.listMarkets(state),
      tax: this.api.getTaxRules(this.taxYear, state),
    }).subscribe({
      next: ({ markets, tax }) => {
        this.markets.set(markets.markets);
        this.taxRulesMessage.set(tax.found ? null : tax.message);
        this.marketsState.set('idle');
      },
      error: () => this.marketsState.set('error'),
    });
  }

  // ---- Form helpers -------------------------------------------------------

  private money(label: string) {
    return this.fb.control<number | null>(null, numberField(label, { max: MONTHLY_MAX }));
  }

  /** Validators that depend on other answers (income type, override, misc type). */
  private syncConditionalValidators(): void {
    const income = this.form.controls.income.controls;
    const expenses = this.form.controls.expenses.controls;
    const limits = DEFAULT_INCOME_LIMITS;
    const hourly = income.kind.value === 'hourly';
    const noTaxRules = this.store.data().market !== undefined && !this.store.data().taxRules;

    setValidator(income.annualSalary, hourly ? null : numberField('Annual salary', { max: limits.maxAnnualSalary }));
    setValidator(income.hourlyRate, hourly ? numberField('Hourly rate', { max: limits.maxHourlyRate }) : null);
    setValidator(
      income.hoursPerWeek,
      hourly ? numberField('Hours per week', { max: limits.maxHoursPerWeek, unit: ' hours' }) : null,
    );
    setValidator(
      income.weeksPerYear,
      hourly ? numberField('Weeks per year', { max: limits.maxWeeksPerYear, unit: ' weeks' }) : null,
    );
    if (noTaxRules && !income.useNetOverride.value) income.useNetOverride.setValue(true, { emitEvent: false });
    setValidator(
      income.netMonthlyOverride,
      income.useNetOverride.value ? numberField('Monthly take-home pay', { max: MONTHLY_MAX }) : null,
    );
    setValidator(
      expenses.miscPercent,
      expenses.miscKind.value === 'percentOfNet' ? numberField('Percent of take-home pay', { max: 100, unit: '%' }) : null,
    );
    setValidator(
      expenses.miscAmount,
      expenses.miscKind.value === 'fixed' ? numberField('Other spending', { max: MONTHLY_MAX }) : null,
    );

  }

  /** Returning from the results (or Back) keeps every entry. */
  private restoreAnswers(): void {
    const saved = this.store.answers();
    if (Object.keys(saved).length === 0) return;
    this.form.patchValue(saved, { emitEvent: false });
    this.form.updateValueAndValidity();
    this.taxRulesMessage.set(this.store.data().taxRulesMessage ?? null);
    const state = saved.location?.state;
    if (state) this.loadStateData(state);
  }

  private groupAt(step: number) {
    return this.form.controls[STEPS[step].key];
  }

  private goTo(step: number): void {
    this.currentStep.set(step);
    setTimeout(() => this.heading()?.nativeElement.focus());
  }

  private focusFirstInvalid(): void {
    setTimeout(() =>
      this.host.nativeElement.querySelector<HTMLElement>('input.ng-invalid, select.ng-invalid')?.focus(),
    );
  }
}

function setValidator(control: AbstractControl, validator: ValidatorFn | null): void {
  control.setValidators(validator);
  control.updateValueAndValidity({ emitEvent: false });
}

function round(value: number, places: number): number {
  const f = 10 ** places;
  return Math.round(value * f) / f;
}
