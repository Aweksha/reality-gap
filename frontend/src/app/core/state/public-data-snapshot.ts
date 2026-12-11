import { ApiMortgageRate, ApiTaxRules, MarketDetail } from '../api/api-types';

/** Public data fetched during the questionnaire, kept with the answers for the results. */
export interface PublicDataSnapshot {
  market: MarketDetail;
  /** null when the state's rules aren't available; the user must then give take-home pay. */
  taxRules: ApiTaxRules | null;
  taxRulesMessage: string | null;
  /** null when no rate is available; the user then enters one. */
  mortgageRate: ApiMortgageRate | null;
}
