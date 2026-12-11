/** Gap classification, MVP 1 subset (spec 5.7). */
import { TimelineResult } from './timeline';

export type GapClassification =
  | 'income-gap'
  | 'housing-market-gap'
  | 'mortgage-qualification-gap'
  | 'achievable-path';

/**
 * Order matters. The spec lists "not reachable within 30 years" under Income Gap,
 * but T3 expects Housing Market Gap when the target outgrows savings. So a
 * widening gap is checked before the general unreachable case.
 */
export function classifyGap(
  surplus: number,
  timeline: TimelineResult,
  mortgagePasses: boolean,
): GapClassification {
  const savingsGateMet = timeline.status === 'reached' || timeline.status === 'already-reached';
  if (savingsGateMet) {
    return mortgagePasses ? 'achievable-path' : 'mortgage-qualification-gap';
  }
  if (surplus > 0 && timeline.gapWidening) return 'housing-market-gap';
  return 'income-gap';
}
