import { Pipe, PipeTransform } from '@angular/core';

/**
 * Formats a numeric value (or string representation of a number) to a string with exactly 2 decimal places.
 * Falls back to '0.00' for null, undefined, or invalid inputs.
 */
export function formatAmount(value: number | string | null | undefined): string {
  if (value === null || value === undefined) {
    return '0/-';
  }
  const num = Number(value);
  if (isNaN(num)) {
    return '0/-';
  }
  const str = num.toFixed(2);
  return str.replace(/\.00$/, '') + '/-';
}

/**
 * Formats currency values for PDF display, removing .00 and appending /-
 */
export function formatPdfCurrency(value: number | string | null | undefined): string {
  if (value === null || value === undefined) {
    return '0/-';
  }
  const num = Number(value);
  if (isNaN(num)) {
    return '0/-';
  }
  const str = num.toFixed(2);
  return str.replace(/\.00$/, '') + '/-';
}

/**
 * Rounds a numeric value to exactly 2 decimal places to prevent floating-point precision issues.
 */
export function roundAmount(value: number | string | null | undefined): number {
  if (value === null || value === undefined) {
    return 0;
  }
  const num = Number(value);
  if (isNaN(num)) {
    return 0;
  }
  return Number(num.toFixed(2));
}

@Pipe({
  name: 'amount',
  standalone: true
})
export class AmountPipe implements PipeTransform {
  transform(value: number | string | null | undefined): string {
    return formatAmount(value);
  }
}
