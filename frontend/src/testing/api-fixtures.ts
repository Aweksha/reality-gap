/** API-shaped test data. Used only by specs. */
import { ApiMortgageRate, ApiSource, ApiTaxRules, MarketDetail, MarketList } from '../app/core/api/api-types';

const source = (over: Partial<ApiSource>): ApiSource => ({
  name: 'Test source',
  url: 'https://example.gov/source',
  observation_date: '2026-01-01',
  retrieved_date: '2026-12-11',
  geography_level: 'national',
  refresh: 'yearly',
  ...over,
});

export const TX_MARKETS: MarketList = {
  state: 'TX',
  markets: [
    { market_id: 'city-10221', name: 'Austin', state: 'TX', geography_level: 'city', metro_name: 'Austin-Round Rock-San Marcos, TX' },
    { market_id: 'city-38128', name: 'Houston', state: 'TX', geography_level: 'city', metro_name: 'Houston-Pasadena-The Woodlands, TX' },
  ],
};

/** 61 monthly values: 150,000 rising to 180,000 over five years. */
export const HOUSTON: MarketDetail = {
  ...TX_MARKETS.markets[1],
  county_name: 'Harris County',
  value_label: 'Bottom-tier home value',
  entry_tier_value: 180_000,
  observation_date: '2026-10-31',
  history: Array.from({ length: 61 }, (_, i) => ({
    date: `m${i}`,
    value: i === 60 ? 180_000 : i === 0 ? 150_000 : 160_000,
  })),
  source: source({
    name: 'Zillow Home Value Index (ZHVI), bottom tier',
    url: 'https://www.zillow.com/research/data/',
    observation_date: '2026-10-31',
    geography_level: 'city',
    refresh: 'monthly',
  }),
};

export const TAX_2026_TX: ApiTaxRules = {
  tax_year: 2026,
  filing_status: 'single',
  federal: {
    tax_year: 2026,
    standard_deduction: 16_100,
    brackets: [
      { up_to: 12_400, rate: 0.1 },
      { up_to: 50_400, rate: 0.12 },
      { up_to: 105_700, rate: 0.22 },
      { up_to: 201_775, rate: 0.24 },
      { up_to: 256_225, rate: 0.32 },
      { up_to: 640_600, rate: 0.35 },
      { up_to: null, rate: 0.37 },
    ],
    source: source({ name: 'IRS Rev. Proc. 2025-32', url: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf' }),
  },
  fica: {
    tax_year: 2026,
    social_security_rate: 0.062,
    social_security_wage_base: 184_500,
    medicare_rate: 0.0145,
    additional_medicare_rate: 0.009,
    additional_medicare_threshold: 200_000,
    source: source({ name: 'SSA', url: 'https://www.ssa.gov/oact/cola/cbb.html' }),
  },
  state: {
    tax_year: 2026,
    state: 'TX',
    has_income_tax: false,
    standard_deduction: 0,
    personal_exemption: 0,
    brackets: [],
    source: source({ name: 'Texas Comptroller', url: 'https://comptroller.texas.gov/taxes/', geography_level: 'state' }),
  },
};

export const MORTGAGE_RATE: ApiMortgageRate = {
  series_id: 'MORTGAGE30US',
  rate: 0.0623,
  term_years: 30,
  source: source({
    name: 'Freddie Mac PMMS, via FRED',
    url: 'https://fred.stlouisfed.org/series/MORTGAGE30US',
    observation_date: '2026-12-03',
    refresh: 'weekly',
  }),
};
