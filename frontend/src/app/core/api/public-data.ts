import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, switchMap, throwError, timeout } from 'rxjs';
import { SourceRef, TaxBracket, TaxRules } from '../../engine';
import { API_URL } from './api-config';
import {
  ApiBracket,
  ApiMortgageRate,
  ApiSource,
  ApiTaxRules,
  MarketDetail,
  MarketList,
} from './api-types';

const TIMEOUT_MS = 8000;

/** "Not available" is a normal answer (404), distinct from the API being down. */
export type Lookup<T> = { found: true; value: T } | { found: false; message: string };

/**
 * Public data, published as static JSON files. Requests carry only a state
 * code, a tax year or a market id in the path (NFR-1). Each response is cached
 * for the session (NFR-5); failed requests are not cached, so a retry tries again.
 */
@Injectable({ providedIn: 'root' })
export class PublicDataService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);
  private readonly cache = new Map<string, Observable<unknown>>();

  listMarkets(state: string): Observable<MarketList> {
    return this.get<MarketList>(`/v1/markets/state/${safe(state)}.json`);
  }

  getMarket(marketId: string): Observable<Lookup<MarketDetail>> {
    return this.lookup<MarketDetail>(`/v1/markets/${safe(marketId)}.json`, 'No housing data for this market.');
  }

  /**
   * Rules for `year`, or the year before if `year` isn't published yet (early
   * in a new year). The returned rules carry their own tax year, shown in the panels.
   */
  getTaxRules(year: number, state: string): Observable<Lookup<ApiTaxRules>> {
    const comingSoon = `State tax rules for ${state} are coming soon.`;
    return this.lookup<ApiTaxRules>(`/v1/tax-rules/${year}/${safe(state)}.json`, comingSoon).pipe(
      switchMap(result =>
        result.found ? of(result) : this.lookup<ApiTaxRules>(`/v1/tax-rules/${year - 1}/${safe(state)}.json`, comingSoon),
      ),
    );
  }

  getMortgageRate(): Observable<Lookup<ApiMortgageRate>> {
    return this.lookup<ApiMortgageRate>('/v1/rates/mortgage.json', 'No mortgage rate data is available yet.');
  }

  private get<T>(path: string): Observable<T> {
    const cached = this.cache.get(path);
    if (cached) return cached as Observable<T>;
    const request = this.http.get<T>(`${this.apiUrl}${path}`).pipe(
      timeout(TIMEOUT_MS),
      catchError((error: unknown) => {
        this.cache.delete(path);
        return throwError(() => error);
      }),
      shareReplay(1),
    );
    this.cache.set(path, request);
    return request;
  }

  /** A missing file (404) is a normal "not available" answer, not an outage. */
  private lookup<T>(path: string, notFoundMessage: string): Observable<Lookup<T>> {
    return this.get<T>(path).pipe(
      map((value): Lookup<T> => ({ found: true, value })),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          return of<Lookup<T>>({ found: false, message: notFoundMessage });
        }
        return throwError(() => error);
      }),
    );
  }
}

/** Path segments are state codes and market ids; anything else is refused. */
function safe(segment: string): string {
  if (!/^[A-Za-z0-9-]+$/.test(segment)) throw new Error(`Unexpected path segment: ${segment}`);
  return segment;
}

/** Plain-language message for a failed request (FE-5). */
export function apiErrorMessage(): string {
  return "We couldn't reach the data service. Check your connection and try again.";
}

export function toSourceRef(s: ApiSource): SourceRef {
  return { name: s.name, url: s.url, observationDate: s.observation_date, retrievedDate: s.retrieved_date };
}

function toBrackets(brackets: ApiBracket[]): TaxBracket[] {
  return brackets.map(b => ({ upTo: b.up_to, rate: b.rate }));
}

/** Converts the API's tax rules to the engine's input shape. */
export function toEngineTaxRules(r: ApiTaxRules): TaxRules {
  return {
    federal: {
      taxYear: r.federal.tax_year,
      standardDeduction: r.federal.standard_deduction,
      brackets: toBrackets(r.federal.brackets),
      source: toSourceRef(r.federal.source),
    },
    fica: {
      taxYear: r.fica.tax_year,
      socialSecurityRate: r.fica.social_security_rate,
      socialSecurityWageBase: r.fica.social_security_wage_base,
      medicareRate: r.fica.medicare_rate,
      additionalMedicareRate: r.fica.additional_medicare_rate,
      additionalMedicareThreshold: r.fica.additional_medicare_threshold,
      source: toSourceRef(r.fica.source),
    },
    state: {
      taxYear: r.state.tax_year,
      state: r.state.state,
      hasIncomeTax: r.state.has_income_tax,
      standardDeduction: r.state.standard_deduction,
      personalExemption: r.state.personal_exemption,
      brackets: toBrackets(r.state.brackets),
      source: toSourceRef(r.state.source),
    },
  };
}
