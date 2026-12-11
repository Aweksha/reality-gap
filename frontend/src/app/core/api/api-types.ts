/** Response shapes of the read-only API (see the API's /docs). snake_case as served. */

export interface ApiSource {
  name: string;
  url: string;
  observation_date: string;
  retrieved_date: string;
  geography_level: string;
  refresh: 'weekly' | 'monthly' | 'yearly';
}

export interface MarketSummary {
  market_id: string;
  name: string;
  state: string;
  geography_level: string;
  metro_name: string | null;
}

export interface MarketList {
  state: string;
  markets: MarketSummary[];
}

export interface MarketDetail extends MarketSummary {
  county_name: string | null;
  value_label: string;
  entry_tier_value: number;
  observation_date: string;
  history: { date: string; value: number }[];
  source: ApiSource;
}

export interface ApiBracket {
  up_to: number | null;
  rate: number;
}

export interface ApiTaxRules {
  tax_year: number;
  filing_status: string;
  federal: { tax_year: number; standard_deduction: number; brackets: ApiBracket[]; source: ApiSource };
  fica: {
    tax_year: number;
    social_security_rate: number;
    social_security_wage_base: number;
    medicare_rate: number;
    additional_medicare_rate: number;
    additional_medicare_threshold: number;
    source: ApiSource;
  };
  state: {
    tax_year: number;
    state: string;
    has_income_tax: boolean;
    standard_deduction: number;
    personal_exemption: number;
    brackets: ApiBracket[];
    source: ApiSource;
  };
}

export interface ApiMortgageRate {
  series_id: string;
  rate: number;
  term_years: number;
  source: ApiSource;
}
