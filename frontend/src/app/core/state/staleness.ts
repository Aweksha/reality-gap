import { ApiSource } from '../api/api-types';

/**
 * Days after its observation date before a dataset counts as out of date
 * (spec 6). Each window is the refresh cadence plus one publication lag.
 */
const MAX_AGE_DAYS: Record<ApiSource['refresh'], number> = {
  weekly: 14,
  monthly: 62,
  yearly: 400,
};

export function isStale(source: ApiSource, today: Date = new Date()): boolean {
  const observed = new Date(`${source.observation_date}T00:00:00`);
  const ageDays = (today.getTime() - observed.getTime()) / 86_400_000;
  return ageDays > MAX_AGE_DAYS[source.refresh];
}
