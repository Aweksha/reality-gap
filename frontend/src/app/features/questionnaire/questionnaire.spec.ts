import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { API_URL } from '../../core/api/api-config';
import { SessionStore } from '../../core/state/session-store';
import { toEngineInput } from '../../core/state/to-engine-input';
import { runAffordability } from '../../engine';
import { HOUSTON, MORTGAGE_RATE, TAX_2026_TX, TX_MARKETS } from '../../../testing/api-fixtures';
import { Questionnaire } from './questionnaire';

const API = 'http://api.test';
/** T10: the only requests the app may make. None can carry a user's numbers. */
const ALLOWED_REQUEST = /^http:\/\/api\.test\/v1\/(markets\/state\/[A-Z]{2}|markets\/[a-z]+-\d+|tax-rules\/\d{4}\/[A-Z]{2}|rates\/mortgage)\.json$/;

describe('Questionnaire', () => {
  let fixture: ComponentFixture<Questionnaire>;
  let c: Questionnaire;
  let http: HttpTestingController;
  let store: SessionStore;
  let navigate: ReturnType<typeof vi.spyOn>;
  const requested: string[] = [];

  /** Answer every pending request from `responses`, recording each URL. */
  function respond(responses: Record<string, unknown>): void {
    for (const req of http.match(() => true)) {
      requested.push(req.request.urlWithParams);
      expect(req.request.method).toBe('GET');
      expect(req.request.body).toBeNull();
      const path = req.request.urlWithParams.replace(API, '');
      const body = responses[path];
      if (body === undefined) throw new Error(`Unexpected request ${path}`);
      if (body instanceof Error) req.error(new ProgressEvent('error'));
      else if (typeof body === 'object' && body !== null && 'status404' in body) {
        req.flush({ detail: (body as { status404: string }).status404 }, { status: 404, statusText: 'Not Found' });
      } else req.flush(body);
    }
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const taxUrl = (state: string, year = c.taxYear) => `/v1/tax-rules/${year}/${state}.json`;

  function chooseHouston(): void {
    c.form.controls.location.controls.state.setValue('TX');
    respond({ '/v1/markets/state/TX.json': TX_MARKETS, [taxUrl('TX')]: TAX_2026_TX });
    c.form.controls.location.controls.marketId.setValue('city-38128');
    fixture.detectChanges();
    c.next();
    respond({ '/v1/markets/city-38128.json': HOUSTON });
  }

  beforeEach(() => {
    requested.length = 0;
    TestBed.configureTestingModule({
      imports: [Questionnaire],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: API }],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(SessionStore);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(Questionnaire);
    c = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('completes a full run end to end and sends no personal values (phase 4 gate, T8, T10)', () => {
    expect(text()).toContain('Step 1 of 7');
    chooseHouston();
    expect(c.currentStep()).toBe(1);

    // Income: Texas, $45,000 (T8)
    c.form.controls.income.controls.annualSalary.setValue(45_000);
    fixture.detectChanges();
    expect(text()).toContain('$45,000');
    expect(c.taxEstimate()!.state).toBe(0);
    expect(c.taxEstimate()!.netMonthly).toBeCloseTo(38_337.5 / 12, 9);
    c.next();

    c.form.controls.expenses.patchValue({ housing: 1_100, utilities: 200, food: 400, transportation: 250, healthcare: 150 });
    fixture.detectChanges();
    expect(text()).toContain('$2,100'); // running total (FR-EXP-4)
    c.next();

    c.form.controls.debt.controls.monthlyNonHousingDebt.setValue(300);
    c.next();

    c.form.controls.savings.patchValue({ currentSavings: 2_000, emergencyFundMonths: 1 });
    fixture.detectChanges();
    expect(text()).toContain('$100'); // emergency fund still to save (FR-SAV-4)
    c.next();
    respond({ '/v1/rates/mortgage.json': MORTGAGE_RATE });

    // Housing: defaults from the market and the weekly rate (FR-HSG-4)
    expect(c.currentStep()).toBe(5);
    const housing = c.form.controls.housing.controls;
    expect(housing.mortgageRatePercent.value).toBe(6.23);
    expect(housing.appreciationPercent.value).toBe(3.71); // (180k / 150k)^(1/5) − 1
    expect(housing.closingCostPercent.value).toBe(3);
    expect(housing.dtiLimitPercent.value).toBe(43);
    expect(text()).toContain('$180,000');
    expect(text()).toContain('Bottom-tier home value');

    housing.propertyTaxRatePercent.setValue(1.8);
    housing.annualInsurance.setValue(2_400);
    c.next();

    expect(navigate).toHaveBeenCalledWith(['/dashboard']);
    const finished = store.finished()!;
    const result = runAffordability(toEngineInput(finished.answers, finished.data));
    expect(result.ok).toBe(true);

    // T10: every request was a public-data GET with no user values.
    expect(requested.length).toBeGreaterThan(0);
    for (const url of requested) expect(url).toMatch(ALLOWED_REQUEST);
  });

  it('T11: rejects 200 hours a week and a negative salary with clear messages', () => {
    chooseHouston();
    const income = c.form.controls.income.controls;

    income.annualSalary.setValue(-5);
    c.next();
    fixture.detectChanges();
    expect(c.currentStep()).toBe(1);
    expect(text()).toContain("Annual salary can't be negative.");

    income.kind.setValue('hourly');
    income.hourlyRate.setValue(20);
    income.hoursPerWeek.setValue(200);
    c.next();
    fixture.detectChanges();
    expect(c.currentStep()).toBe(1);
    expect(text()).toContain("Hours per week can't be more than 168 hours.");
  });

  it('blocks a zero income and asks for one (spec 5.8)', () => {
    chooseHouston();
    c.form.controls.income.controls.annualSalary.setValue(0);
    c.next();
    fixture.detectChanges();
    expect(c.currentStep()).toBe(1);
    expect(text()).toContain('Enter an income above $0');
  });

  it('requires take-home pay when the state has no tax rules yet', () => {
    c.form.controls.location.controls.state.setValue('CA');
    respond({
      '/v1/markets/state/CA.json': { state: 'CA', markets: [{ ...TX_MARKETS.markets[0], market_id: 'city-1', state: 'CA', name: 'Fresno' }] },
      [taxUrl('CA')]: { status404: '' },
    });
    respond({ [taxUrl('CA', c.taxYear - 1)]: { status404: '' } });
    expect(text()).toContain('coming soon');
    c.form.controls.location.controls.marketId.setValue('city-1');
    c.next();
    respond({ '/v1/markets/city-1.json': { ...HOUSTON, market_id: 'city-1' }, [taxUrl('CA')]: { status404: '' } });
    respond({ [taxUrl('CA', c.taxYear - 1)]: { status404: '' } });

    const income = c.form.controls.income.controls;
    expect(income.useNetOverride.value).toBe(true);
    income.annualSalary.setValue(50_000);
    c.next();
    fixture.detectChanges();
    expect(c.currentStep()).toBe(1);
    expect(text()).toContain('Enter monthly take-home pay');
    income.netMonthlyOverride.setValue(3_200);
    c.next();
    expect(c.currentStep()).toBe(2);
  });

  it('shows a readable error with a retry when the API is down (FE-5, NFR-6)', () => {
    c.form.controls.location.controls.state.setValue('TX');
    respond({ '/v1/markets/state/TX.json': new Error('down'), [taxUrl('TX')]: new Error('down') });
    expect(text()).toContain("We couldn't load cities for Texas.");

    c.retryMarkets();
    respond({ '/v1/markets/state/TX.json': TX_MARKETS, [taxUrl('TX')]: TAX_2026_TX });
    expect(text()).toContain('Houston');
  });

  it('says so when the chosen city has no housing data', () => {
    c.form.controls.location.controls.state.setValue('TX');
    respond({ '/v1/markets/state/TX.json': TX_MARKETS, [taxUrl('TX')]: TAX_2026_TX });
    c.form.controls.location.controls.marketId.setValue('city-38128');
    c.next();
    respond({ '/v1/markets/city-38128.json': { status404: '' } });
    expect(c.currentStep()).toBe(0);
    expect(text()).toContain("We don't have housing data for Houston right now.");
  });

  it('asks for a state and city before continuing', () => {
    c.next();
    fixture.detectChanges();
    expect(c.currentStep()).toBe(0);
    expect(text()).toContain('Choose a state.');
  });

  it('keeps entries when going back, and Start over clears them (FE-10)', () => {
    chooseHouston();
    c.form.controls.income.controls.annualSalary.setValue(45_000);
    c.next();
    c.back();
    expect(c.currentStep()).toBe(1);
    expect(c.form.controls.income.controls.annualSalary.value).toBe(45_000);

    c.startOver();
    expect(c.currentStep()).toBe(0);
    expect(c.form.controls.income.controls.annualSalary.value).toBeNull();
    expect(c.form.controls.location.controls.state.value).toBe('');
    expect(store.answers()).toEqual({});
  });

  it('explains on every step why it asks (FE-4)', () => {
    for (const step of c.steps) expect(step.why.length).toBeGreaterThan(20);
    expect(text()).toContain(c.steps[0].why);
  });
});
