/** Essential expenses, misc allocation and monthly surplus (FR-EXP, spec 5.2). */

/** Each category is kept separately (FR-EXP-2). */
export interface EssentialExpenses {
  housing: number;
  utilities: number;
  food: number;
  transportation: number;
  healthcare: number;
}

export type MiscAllocation =
  | { kind: 'none' }
  | { kind: 'percentOfNet'; percent: number }
  | { kind: 'fixed'; amount: number };

export function totalEssentials(e: EssentialExpenses): number {
  return e.housing + e.utilities + e.food + e.transportation + e.healthcare;
}

export function miscAmount(misc: MiscAllocation, netMonthly: number): number {
  switch (misc.kind) {
    case 'none':
      return 0;
    case 'percentOfNet':
      return netMonthly * misc.percent;
    case 'fixed':
      return misc.amount;
  }
}

/** Surplus = Net_monthly − Essentials − Debt − Misc. Zero or less is structurally impossible. */
export function monthlySurplus(
  netMonthly: number,
  essentials: number,
  debt: number,
  misc: number,
): number {
  return netMonthly - essentials - debt - misc;
}
