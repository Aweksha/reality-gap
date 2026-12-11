import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { API_URL } from './api-config';
import { PublicDataService, toEngineTaxRules } from './public-data';
import { netIncome } from '../../engine';
import { TAX_2026_TX, TX_MARKETS } from '../../../testing/api-fixtures';

describe('PublicDataService', () => {
  let api: PublicDataService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: 'http://api.test' }],
    });
    api = TestBed.inject(PublicDataService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('caches responses for the session (NFR-5)', async () => {
    const first = firstValueFrom(api.listMarkets('TX'));
    http.expectOne('http://api.test/v1/markets/state/TX.json').flush(TX_MARKETS);
    expect(await first).toEqual(TX_MARKETS);

    expect(await firstValueFrom(api.listMarkets('TX'))).toEqual(TX_MARKETS);
    http.expectNone('http://api.test/v1/markets/state/TX.json');
  });

  it('does not cache failures, so a retry asks again (FE-5)', async () => {
    const failed = firstValueFrom(api.listMarkets('TX'));
    http.expectOne('http://api.test/v1/markets/state/TX.json').error(new ProgressEvent('error'));
    await expect(failed).rejects.toBeTruthy();

    const retry = firstValueFrom(api.listMarkets('TX'));
    http.expectOne('http://api.test/v1/markets/state/TX.json').flush(TX_MARKETS);
    expect(await retry).toEqual(TX_MARKETS);
  });

  it('turns a missing file into a "not available" answer', async () => {
    const result = firstValueFrom(api.getTaxRules(2027, 'CA'));
    http.expectOne('http://api.test/v1/tax-rules/2027/CA.json').flush('', { status: 404, statusText: 'Not Found' });
    http.expectOne('http://api.test/v1/tax-rules/2026/CA.json').flush('', { status: 404, statusText: 'Not Found' });
    expect(await result).toEqual({ found: false, message: 'State tax rules for CA are coming soon.' });
  });

  it("falls back to last year's tax rules early in a new year", async () => {
    const result = firstValueFrom(api.getTaxRules(2027, 'TX'));
    http.expectOne('http://api.test/v1/tax-rules/2027/TX.json').flush('', { status: 404, statusText: 'Not Found' });
    http.expectOne('http://api.test/v1/tax-rules/2026/TX.json').flush(TAX_2026_TX);
    expect(await result).toEqual({ found: true, value: TAX_2026_TX });
  });

  it('refuses path segments that are not codes or ids', () => {
    expect(() => api.getMarket('../secrets')).toThrow('Unexpected path segment');
  });

  it('passes server errors through as errors', async () => {
    const result = firstValueFrom(api.getMortgageRate());
    http.expectOne('http://api.test/v1/rates/mortgage.json').flush(null, { status: 500, statusText: 'Server Error' });
    await expect(result).rejects.toBeTruthy();
  });

  it('T8: maps API tax rules to the engine and Texas tax is $0', async () => {
    const rules = toEngineTaxRules(TAX_2026_TX);
    const net = netIncome(45_000, rules);
    expect(net.state).toBe(0);
    expect(net.federal).toBeCloseTo(3_220, 6);
    expect(net.fica.total).toBeCloseTo(3_442.5, 6);
    expect(rules.state.source.url).toBe('https://comptroller.texas.gov/taxes/');
    expect(rules.federal.taxYear).toBe(2026);
  });
});
