/**
 * Test-only tax rules for 2026. In the app these load from the API (phase 3);
 * the engine never contains them.
 * Federal: IRS Rev. Proc. 2025-32. FICA wage base: SSA, 2026 COLA notice.
 */
import { TaxRules } from './types';

export const TAX_RULES_2026_TX: TaxRules = {
  federal: {
    taxYear: 2026,
    standardDeduction: 16_100,
    brackets: [
      { upTo: 12_400, rate: 0.1 },
      { upTo: 50_400, rate: 0.12 },
      { upTo: 105_700, rate: 0.22 },
      { upTo: 201_775, rate: 0.24 },
      { upTo: 256_225, rate: 0.32 },
      { upTo: 640_600, rate: 0.35 },
      { upTo: null, rate: 0.37 },
    ],
    source: {
      name: 'IRS Rev. Proc. 2025-32',
      url: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf',
    },
  },
  fica: {
    taxYear: 2026,
    socialSecurityRate: 0.062,
    socialSecurityWageBase: 184_500,
    medicareRate: 0.0145,
    additionalMedicareRate: 0.009,
    additionalMedicareThreshold: 200_000,
    source: {
      name: 'SSA contribution and benefit base',
      url: 'https://www.ssa.gov/oact/cola/cbb.html',
    },
  },
  state: {
    taxYear: 2026,
    state: 'TX',
    hasIncomeTax: false,
    standardDeduction: 0,
    personalExemption: 0,
    brackets: [],
    source: { name: 'Texas Comptroller', url: 'https://comptroller.texas.gov/taxes/' },
  },
};
