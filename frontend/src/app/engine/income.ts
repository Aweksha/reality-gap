/** Income inputs, validation and gross income (FR-INC, spec 5.8). */

export type IncomeInput =
  | { kind: 'salaried'; annualSalary: number }
  | { kind: 'hourly'; hourlyRate: number; hoursPerWeek: number; weeksPerYear: number };

/** Sanity caps for FR-INC-4. Passed in so they can be tuned without code changes. */
export interface IncomeLimits {
  maxAnnualSalary: number;
  maxHourlyRate: number;
  maxHoursPerWeek: number;
  maxWeeksPerYear: number;
}

export const DEFAULT_INCOME_LIMITS: IncomeLimits = {
  maxAnnualSalary: 10_000_000,
  maxHourlyRate: 5_000,
  maxHoursPerWeek: 168,
  maxWeeksPerYear: 52,
};

export const DEFAULT_WEEKS_PER_YEAR = 52;

export interface FieldError {
  field: string;
  message: string;
}

function checkField(
  errors: FieldError[],
  field: string,
  label: string,
  value: number,
  max: number,
  unit = '',
): void {
  if (!Number.isFinite(value)) {
    errors.push({ field, message: `Enter a number for ${label}.` });
  } else if (value < 0) {
    errors.push({ field, message: `${label} can't be negative.` });
  } else if (value > max) {
    errors.push({ field, message: `${label} can't be more than ${max.toLocaleString('en-US')}${unit}.` });
  }
}

/** Returns plain-language errors; an empty list means the input is usable. */
export function validateIncome(
  input: IncomeInput,
  limits: IncomeLimits = DEFAULT_INCOME_LIMITS,
): FieldError[] {
  const errors: FieldError[] = [];
  if (input.kind === 'salaried') {
    checkField(errors, 'annualSalary', 'Annual salary', input.annualSalary, limits.maxAnnualSalary);
  } else {
    checkField(errors, 'hourlyRate', 'Hourly rate', input.hourlyRate, limits.maxHourlyRate);
    checkField(errors, 'hoursPerWeek', 'Hours per week', input.hoursPerWeek, limits.maxHoursPerWeek, ' hours');
    checkField(errors, 'weeksPerYear', 'Weeks per year', input.weeksPerYear, limits.maxWeeksPerYear, ' weeks');
  }
  if (errors.length === 0 && grossAnnualIncome(input) === 0) {
    errors.push({ field: 'income', message: 'Enter an income above $0 so we can calculate your results.' });
  }
  return errors;
}

/** FR-INC-5: gross annual income from either income type. */
export function grossAnnualIncome(input: IncomeInput): number {
  return input.kind === 'salaried'
    ? input.annualSalary
    : input.hourlyRate * input.hoursPerWeek * input.weeksPerYear;
}
