import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Validators that carry their own plain-language message (FE-2), so the
 * template can show `control.errors.message` without a lookup table.
 */
export function numberField(label: string, options: { min?: number; max: number; required?: boolean; unit?: string }): ValidatorFn {
  const { min = 0, max, required = true, unit = '' } = options;
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value as number | null;
    if (value === null || value === undefined || (value as unknown) === '') {
      return required ? { message: `Enter ${label.toLowerCase()}. Use 0 if none.` } : null;
    }
    if (!Number.isFinite(value)) return { message: `Enter a number for ${label.toLowerCase()}.` };
    if (value < min) {
      return { message: min === 0 ? `${label} can't be negative.` : `${label} must be at least ${min}${unit}.` };
    }
    if (value > max) return { message: `${label} can't be more than ${max.toLocaleString('en-US')}${unit}.` };
    return null;
  };
}

export function requiredChoice(message: string): ValidatorFn {
  return control => (control.value ? null : { message });
}

/** The message to show for a control, once the user has left it or tried to continue. */
export function errorMessage(control: AbstractControl): string | null {
  if (!control.touched || !control.errors) return null;
  return (control.errors['message'] as string | undefined) ?? 'Check this value.';
}
