/**
 * UUID Validation Utility
 *
 * SEC-015: Add UUID validation on query parameters
 *
 * Validates UUID format before database queries to:
 * - Prevent unnecessary database queries with invalid IDs
 * - Protect against potential injection vectors
 * - Return clear 400 errors for malformed UUID parameters
 */

/**
 * Standard UUID v4 regex pattern
 * Matches: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
 * Where x is a hexadecimal digit (0-9, a-f, A-F)
 */
const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Check if a string is a valid UUID v4 format.
 *
 * @param value - The string to validate
 * @returns true if the value is a valid UUID v4 format
 *
 * @example
 * isValidUUID('550e8400-e29b-41d4-a716-446655440000') // true
 * isValidUUID('invalid-uuid') // false
 * isValidUUID('') // false
 * isValidUUID(null) // false
 */
export function isValidUUID(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  return UUID_V4_PATTERN.test(value);
}

/**
 * Validation result type
 */
export type UUIDValidationResult =
  | { valid: true; value: string }
  | { valid: false; error: string };

/**
 * Validate a UUID and return a result object.
 * Useful for more detailed error handling.
 *
 * @param value - The value to validate
 * @param paramName - Name of the parameter for error messages
 * @returns Validation result with value or error message
 *
 * @example
 * const result = validateUUID(params.id, 'id');
 * if (!result.valid) {
 *   return ApiError.badRequest(result.error);
 * }
 */
export function validateUUID(value: unknown, paramName = 'id'): UUIDValidationResult {
  if (value === undefined || value === null || value === '') {
    return { valid: false, error: `Missing required parameter: ${paramName}` };
  }

  if (typeof value !== 'string') {
    return { valid: false, error: `Invalid ${paramName}: must be a string` };
  }

  if (!UUID_V4_PATTERN.test(value)) {
    return { valid: false, error: `Invalid ${paramName}: must be a valid UUID` };
  }

  return { valid: true, value };
}

/**
 * Assert that a value is a valid UUID.
 * Throws an error if validation fails.
 *
 * @param value - The value to validate
 * @param paramName - Name of the parameter for error messages
 * @throws Error if the value is not a valid UUID
 *
 * @example
 * assertValidUUID(params.id, 'id'); // throws if invalid
 */
export function assertValidUUID(value: unknown, paramName = 'id'): asserts value is string {
  const result = validateUUID(value, paramName);
  if (!result.valid) {
    throw new Error(result.error);
  }
}
