/**
 * Input Validation Utilities
 *
 * Safe parsing functions for API inputs that prevent NaN, Infinity,
 * and other invalid values from corrupting the database.
 */

export type ParseNumberResult =
  | { success: true; value: number }
  | { success: false; error: string };

export type ParseDateResult =
  | { success: true; value: Date }
  | { success: false; error: string };

/**
 * Safely parse a string to a float with validation.
 *
 * @param value - The value to parse (string, number, or unknown)
 * @param options - Validation options
 * @returns ParseNumberResult with either the valid number or an error message
 *
 * @example
 * const result = safeParseFloat(body.value, { min: 0, fieldName: 'value' });
 * if (!result.success) return ApiError.badRequest(result.error);
 */
export function safeParseFloat(
  value: unknown,
  options: {
    /** Field name for error messages */
    fieldName?: string;
    /** Minimum allowed value (inclusive) */
    min?: number;
    /** Maximum allowed value (inclusive) */
    max?: number;
    /** Allow negative values (default: true) */
    allowNegative?: boolean;
    /** Allow zero (default: true) */
    allowZero?: boolean;
  } = {}
): ParseNumberResult {
  const {
    fieldName = 'value',
    min,
    max,
    allowNegative = true,
    allowZero = true,
  } = options;

  // Handle null/undefined
  if (value === null || value === undefined || value === '') {
    return { success: false, error: `${fieldName} is required` };
  }

  // Convert to number
  const num = typeof value === 'number' ? value : parseFloat(String(value));

  // Check for NaN
  if (Number.isNaN(num)) {
    return { success: false, error: `${fieldName} must be a valid number` };
  }

  // Check for Infinity
  if (!Number.isFinite(num)) {
    return { success: false, error: `${fieldName} must be a finite number` };
  }

  // Check negative
  if (!allowNegative && num < 0) {
    return { success: false, error: `${fieldName} cannot be negative` };
  }

  // Check zero
  if (!allowZero && num === 0) {
    return { success: false, error: `${fieldName} cannot be zero` };
  }

  // Check min
  if (min !== undefined && num < min) {
    return { success: false, error: `${fieldName} must be at least ${min}` };
  }

  // Check max
  if (max !== undefined && num > max) {
    return { success: false, error: `${fieldName} must be at most ${max}` };
  }

  return { success: true, value: num };
}

/**
 * Safely parse a string to an integer with validation.
 */
export function safeParseInt(
  value: unknown,
  options: {
    fieldName?: string;
    min?: number;
    max?: number;
    allowNegative?: boolean;
    allowZero?: boolean;
  } = {}
): ParseNumberResult {
  const result = safeParseFloat(value, options);
  if (!result.success) return result;

  // Check if it's an integer
  if (!Number.isInteger(result.value)) {
    return {
      success: false,
      error: `${options.fieldName || 'value'} must be a whole number`,
    };
  }

  return result;
}

/**
 * Optional version - returns undefined if value is empty/null, otherwise validates.
 *
 * @example
 * const coverageAmount = safeParseFloatOptional(body.coverageAmount, { min: 0 });
 * if (coverageAmount && !coverageAmount.success) return ApiError.badRequest(coverageAmount.error);
 * // Use coverageAmount?.value (will be undefined if not provided)
 */
export function safeParseFloatOptional(
  value: unknown,
  options: Omit<Parameters<typeof safeParseFloat>[1], never> = {}
): ParseNumberResult | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return safeParseFloat(value, options);
}

/**
 * Safely parse a date string with validation.
 *
 * @param value - The value to parse (string, Date, or unknown)
 * @param options - Validation options
 * @returns ParseDateResult with either the valid Date or an error message
 *
 * @example
 * const result = safeParseDate(body.valuedAt, { fieldName: 'valuedAt' });
 * if (!result.success) return ApiError.badRequest(result.error);
 */
export function safeParseDate(
  value: unknown,
  options: {
    /** Field name for error messages */
    fieldName?: string;
    /** Minimum allowed date */
    min?: Date;
    /** Maximum allowed date */
    max?: Date;
    /** Allow future dates (default: true) */
    allowFuture?: boolean;
    /** Allow past dates (default: true) */
    allowPast?: boolean;
  } = {}
): ParseDateResult {
  const { fieldName = 'date', min, max, allowFuture = true, allowPast = true } = options;

  // Handle null/undefined
  if (value === null || value === undefined || value === '') {
    return { success: false, error: `${fieldName} is required` };
  }

  // Parse the date
  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string' || typeof value === 'number') {
    date = new Date(value);
  } else {
    return { success: false, error: `${fieldName} must be a valid date string` };
  }

  // Check for Invalid Date
  if (Number.isNaN(date.getTime())) {
    return { success: false, error: `${fieldName} is not a valid date` };
  }

  const now = new Date();

  // Check future
  if (!allowFuture && date > now) {
    return { success: false, error: `${fieldName} cannot be in the future` };
  }

  // Check past
  if (!allowPast && date < now) {
    return { success: false, error: `${fieldName} cannot be in the past` };
  }

  // Check min
  if (min && date < min) {
    return { success: false, error: `${fieldName} must be after ${min.toISOString()}` };
  }

  // Check max
  if (max && date > max) {
    return { success: false, error: `${fieldName} must be before ${max.toISOString()}` };
  }

  return { success: true, value: date };
}

/**
 * Optional version - returns undefined if value is empty/null, otherwise validates.
 */
export function safeParseDateOptional(
  value: unknown,
  options: Omit<Parameters<typeof safeParseDate>[1], never> = {}
): ParseDateResult | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return safeParseDate(value, options);
}

/**
 * ISO 8601 date format regex patterns.
 *
 * Matches:
 * - Date only: 2024-01-15
 * - Date with time: 2024-01-15T10:30:00
 * - Date with time and timezone: 2024-01-15T10:30:00Z, 2024-01-15T10:30:00+05:00
 * - Date with milliseconds: 2024-01-15T10:30:00.123Z
 */
const ISO_8601_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_8601_DATETIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})?$/;

/**
 * Check if a string is a valid ISO 8601 date format.
 *
 * @param value - The string to check
 * @returns true if the string matches ISO 8601 format
 *
 * @example
 * isISO8601DateString('2024-01-15') // true
 * isISO8601DateString('2024-01-15T10:30:00Z') // true
 * isISO8601DateString('January 15, 2024') // false
 * isISO8601DateString('01/15/2024') // false
 */
export function isISO8601DateString(value: string): boolean {
  return ISO_8601_DATE_ONLY.test(value) || ISO_8601_DATETIME.test(value);
}

/**
 * Safely parse an ISO 8601 date string with strict format validation.
 *
 * Unlike safeParseDate, this function requires the input to be in ISO 8601 format.
 * This prevents unexpected behavior from locale-specific date formats like
 * "01/15/2024" or "January 15, 2024".
 *
 * @param value - The value to parse (must be an ISO 8601 formatted string)
 * @param options - Validation options
 * @returns ParseDateResult with either the valid Date or an error message
 *
 * @example
 * // Valid formats
 * safeParseISO8601Date('2024-01-15', { fieldName: 'dateFrom' });
 * safeParseISO8601Date('2024-01-15T10:30:00Z', { fieldName: 'dateFrom' });
 *
 * // Invalid formats (will return error)
 * safeParseISO8601Date('01/15/2024', { fieldName: 'dateFrom' });
 * safeParseISO8601Date('January 15, 2024', { fieldName: 'dateFrom' });
 */
export function safeParseISO8601Date(
  value: unknown,
  options: {
    /** Field name for error messages */
    fieldName?: string;
    /** Minimum allowed date */
    min?: Date;
    /** Maximum allowed date */
    max?: Date;
    /** Allow future dates (default: true) */
    allowFuture?: boolean;
    /** Allow past dates (default: true) */
    allowPast?: boolean;
  } = {}
): ParseDateResult {
  const { fieldName = 'date', min, max, allowFuture = true, allowPast = true } = options;

  // Handle null/undefined
  if (value === null || value === undefined || value === '') {
    return { success: false, error: `${fieldName} is required` };
  }

  // Must be a string for ISO 8601 validation
  if (typeof value !== 'string') {
    return {
      success: false,
      error: `${fieldName} must be a valid ISO 8601 date string (e.g., 2024-01-15 or 2024-01-15T10:30:00Z)`,
    };
  }

  // Check format before parsing
  if (!isISO8601DateString(value)) {
    return {
      success: false,
      error: `${fieldName} must be in ISO 8601 format (e.g., 2024-01-15 or 2024-01-15T10:30:00Z)`,
    };
  }

  // Parse the date
  const date = new Date(value);

  // Check for Invalid Date (e.g., 2024-02-30 would pass regex but be invalid)
  if (Number.isNaN(date.getTime())) {
    return { success: false, error: `${fieldName} is not a valid date` };
  }

  const now = new Date();

  // Check future
  if (!allowFuture && date > now) {
    return { success: false, error: `${fieldName} cannot be in the future` };
  }

  // Check past
  if (!allowPast && date < now) {
    return { success: false, error: `${fieldName} cannot be in the past` };
  }

  // Check min
  if (min && date < min) {
    return { success: false, error: `${fieldName} must be after ${min.toISOString()}` };
  }

  // Check max
  if (max && date > max) {
    return { success: false, error: `${fieldName} must be before ${max.toISOString()}` };
  }

  return { success: true, value: date };
}

/**
 * Optional version - returns null if value is empty/null, otherwise validates as ISO 8601.
 *
 * @example
 * const dateFrom = safeParseISO8601DateOptional(params.dateFrom, { fieldName: 'dateFrom' });
 * if (dateFrom && !dateFrom.success) return NextResponse.json({ error: dateFrom.error }, { status: 400 });
 * // Use dateFrom?.value (will be undefined if not provided)
 */
export function safeParseISO8601DateOptional(
  value: unknown,
  options: Omit<Parameters<typeof safeParseISO8601Date>[1], never> = {}
): ParseDateResult | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return safeParseISO8601Date(value, options);
}
