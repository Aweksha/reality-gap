import { DEFAULT_INCOME_LIMITS, grossAnnualIncome, validateIncome } from './income';

describe('grossAnnualIncome (FR-INC-5)', () => {
  it('uses the salary for salaried income', () => {
    expect(grossAnnualIncome({ kind: 'salaried', annualSalary: 45_000 })).toBe(45_000);
  });

  it('multiplies rate × hours × weeks for hourly income', () => {
    expect(
      grossAnnualIncome({ kind: 'hourly', hourlyRate: 20, hoursPerWeek: 40, weeksPerYear: 52 }),
    ).toBe(41_600);
  });
});

describe('validateIncome (FR-INC-4, T11)', () => {
  it('T11: rejects negative income with a clear message', () => {
    const errors = validateIncome({ kind: 'salaried', annualSalary: -1 });
    expect(errors).toEqual([{ field: 'annualSalary', message: "Annual salary can't be negative." }]);
  });

  it('T11: rejects 200 hours per week with a clear message', () => {
    const errors = validateIncome({ kind: 'hourly', hourlyRate: 20, hoursPerWeek: 200, weeksPerYear: 52 });
    expect(errors).toEqual([
      { field: 'hoursPerWeek', message: "Hours per week can't be more than 168 hours." },
    ]);
  });

  it('accepts exactly 168 hours and 52 weeks', () => {
    expect(validateIncome({ kind: 'hourly', hourlyRate: 10, hoursPerWeek: 168, weeksPerYear: 52 })).toEqual([]);
  });

  it('rejects weeks above the cap and non-numbers', () => {
    const errors = validateIncome({ kind: 'hourly', hourlyRate: NaN, hoursPerWeek: 40, weeksPerYear: 53 });
    expect(errors.map(e => e.field)).toEqual(['hourlyRate', 'weeksPerYear']);
    expect(errors[0].message).toBe('Enter a number for Hourly rate.');
  });

  it('rejects a salary above the sanity cap', () => {
    const errors = validateIncome({ kind: 'salaried', annualSalary: DEFAULT_INCOME_LIMITS.maxAnnualSalary + 1 });
    expect(errors[0].field).toBe('annualSalary');
  });

  it('blocks a zero income and asks for one (spec 5.8)', () => {
    expect(validateIncome({ kind: 'salaried', annualSalary: 0 })).toEqual([
      { field: 'income', message: 'Enter an income above $0 so we can calculate your results.' },
    ]);
  });

  it('takes the caps as an input', () => {
    const limits = { ...DEFAULT_INCOME_LIMITS, maxHoursPerWeek: 80 };
    expect(validateIncome({ kind: 'hourly', hourlyRate: 10, hoursPerWeek: 90, weeksPerYear: 52 }, limits)).toHaveLength(1);
  });
});
