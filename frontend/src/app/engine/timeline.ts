/** Month-by-month savings simulation against a rising cash target (FR-SAV, FR-HSG, FR-TLN, spec 5.3–5.5). */

export interface TimelineInput {
  monthlySurplus: number;
  currentSavings: number;
  /** Essentials × EF months (spec 5.3). */
  emergencyFundTarget: number;
  homePrice: number;
  /** e.g. 0.05 for 5% down. */
  downPaymentPct: number;
  /** e.g. 0.03 for 3% closing costs. */
  closingCostPct: number;
  /** Annual appreciation g, compounded monthly as Price × (1 + g/12). */
  annualAppreciation: number;
  /** Monthly return on the down payment fund. 0 in MVP 1; kept for MVP 3. */
  monthlyReturnRate?: number;
  /** Simulation cap in months. Default 360 (30 years). */
  maxMonths?: number;
}

export interface TimelinePoint {
  month: number;
  homePrice: number;
  cashTarget: number;
  emergencyFund: number;
  downPaymentFund: number;
}

export type TimelineStatus =
  | 'structurally-impossible'
  | 'already-reached'
  | 'reached'
  | 'not-reachable';

export interface TimelineResult {
  status: TimelineStatus;
  /** Months until the down payment fund first covers the cash target; null if never. */
  monthsToTarget: number | null;
  /** Months until the emergency fund is full; 0 if already full, null if never. */
  monthsToEmergencyFund: number | null;
  /** Gap between the emergency fund target and current savings, before any saving. */
  emergencyFundGap: number;
  /** Home price in the month the target is met (or the last simulated month). */
  finalHomePrice: number;
  finalCashTarget: number;
  /**
   * True when, by the end, the cash target grows by at least as much each month as
   * the fund does: the gap widens instead of closing (FR-TLN-5).
   */
  gapWidening: boolean;
  /** Month-by-month series for the chart (FR-DSH-5). Month 0 is today. */
  series: TimelinePoint[];
}

export const DEFAULT_MAX_MONTHS = 360;

export function emergencyFundTarget(monthlyEssentials: number, months: number): number {
  return monthlyEssentials * months;
}

export function cashTarget(price: number, downPaymentPct: number, closingCostPct: number): number {
  return price * downPaymentPct + price * closingCostPct;
}

export function simulateTimeline(input: TimelineInput): TimelineResult {
  const {
    monthlySurplus,
    currentSavings,
    emergencyFundTarget: efTarget,
    downPaymentPct,
    closingCostPct,
    annualAppreciation,
    monthlyReturnRate = 0,
    maxMonths = DEFAULT_MAX_MONTHS,
  } = input;

  // Existing savings fill the emergency fund first (spec 5.3).
  let emergencyFund = Math.min(currentSavings, efTarget);
  let downPaymentFund = currentSavings - emergencyFund;
  let price = input.homePrice;
  let target = cashTarget(price, downPaymentPct, closingCostPct);
  const emergencyFundGap = Math.max(0, efTarget - currentSavings);
  let monthsToEmergencyFund: number | null = emergencyFundGap === 0 ? 0 : null;

  const series: TimelinePoint[] = [
    { month: 0, homePrice: price, cashTarget: target, emergencyFund, downPaymentFund },
  ];
  const result = (
    status: TimelineStatus,
    monthsToTarget: number | null,
    gapWidening: boolean,
  ): TimelineResult => ({
    status,
    monthsToTarget,
    monthsToEmergencyFund,
    emergencyFundGap,
    finalHomePrice: price,
    finalCashTarget: target,
    gapWidening,
    series,
  });

  // Already at target: report it; the mortgage gate still runs (spec 5.8, T7).
  if (emergencyFundGap === 0 && downPaymentFund >= target) {
    return result('already-reached', 0, false);
  }

  // No surplus: skip the simulation entirely (FR-TLN-4).
  if (monthlySurplus <= 0) {
    return result('structurally-impossible', null, false);
  }

  let lastFundGrowth = 0;
  let lastTargetGrowth = 0;

  for (let month = 1; month <= maxMonths; month++) {
    const fundBefore = downPaymentFund;
    downPaymentFund *= 1 + monthlyReturnRate;

    // 1. Surplus goes to the emergency fund first, then the down payment fund.
    const toEmergency = Math.min(monthlySurplus, efTarget - emergencyFund);
    emergencyFund += toEmergency;
    downPaymentFund += monthlySurplus - toEmergency;
    if (monthsToEmergencyFund === null && emergencyFund >= efTarget) {
      monthsToEmergencyFund = month;
    }

    // 2–3. Appreciate the price and recompute the target.
    const targetBefore = target;
    price *= 1 + annualAppreciation / 12;
    target = cashTarget(price, downPaymentPct, closingCostPct);

    lastFundGrowth = downPaymentFund - fundBefore;
    lastTargetGrowth = target - targetBefore;
    series.push({ month, homePrice: price, cashTarget: target, emergencyFund, downPaymentFund });

    // 4. Stop when the down payment fund covers the target.
    if (downPaymentFund >= target) {
      return result('reached', month, false);
    }
  }

  // 5. Not reachable within the cap.
  return result('not-reachable', null, lastTargetGrowth >= lastFundGrowth);
}
