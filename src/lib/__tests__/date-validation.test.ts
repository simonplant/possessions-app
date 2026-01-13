/**
 * Tests for ISO 8601 date validation
 *
 * SEC-010: Validate date string formats in API
 *
 * These tests verify:
 * - Valid ISO 8601 date formats are accepted (2024-01-15, 2024-01-15T10:30:00Z)
 * - Invalid date formats are rejected with clear error messages
 * - Graceful handling without server errors
 */

import {
  isISO8601DateString,
  safeParseISO8601Date,
  safeParseISO8601DateOptional,
} from '../validation';

describe('ISO 8601 Date Validation', () => {
  describe('isISO8601DateString', () => {
    describe('valid formats', () => {
      it('accepts date only format (YYYY-MM-DD)', () => {
        expect(isISO8601DateString('2024-01-15')).toBe(true);
        expect(isISO8601DateString('2024-12-31')).toBe(true);
        expect(isISO8601DateString('2000-01-01')).toBe(true);
      });

      it('accepts datetime with Z timezone', () => {
        expect(isISO8601DateString('2024-01-15T10:30:00Z')).toBe(true);
        expect(isISO8601DateString('2024-01-15T00:00:00Z')).toBe(true);
        expect(isISO8601DateString('2024-01-15T23:59:59Z')).toBe(true);
      });

      it('accepts datetime with offset timezone', () => {
        expect(isISO8601DateString('2024-01-15T10:30:00+05:00')).toBe(true);
        expect(isISO8601DateString('2024-01-15T10:30:00-08:00')).toBe(true);
        expect(isISO8601DateString('2024-01-15T10:30:00+00:00')).toBe(true);
      });

      it('accepts datetime with milliseconds', () => {
        expect(isISO8601DateString('2024-01-15T10:30:00.123Z')).toBe(true);
        expect(isISO8601DateString('2024-01-15T10:30:00.1Z')).toBe(true);
        expect(isISO8601DateString('2024-01-15T10:30:00.12Z')).toBe(true);
      });

      it('accepts datetime without timezone (local time)', () => {
        expect(isISO8601DateString('2024-01-15T10:30:00')).toBe(true);
        expect(isISO8601DateString('2024-01-15T00:00:00')).toBe(true);
      });
    });

    describe('invalid formats', () => {
      it('rejects US date format (MM/DD/YYYY)', () => {
        expect(isISO8601DateString('01/15/2024')).toBe(false);
        expect(isISO8601DateString('12/31/2024')).toBe(false);
      });

      it('rejects European date format (DD/MM/YYYY)', () => {
        expect(isISO8601DateString('15/01/2024')).toBe(false);
        expect(isISO8601DateString('31-12-2024')).toBe(false);
      });

      it('rejects natural language dates', () => {
        expect(isISO8601DateString('January 15, 2024')).toBe(false);
        expect(isISO8601DateString('Jan 15 2024')).toBe(false);
        expect(isISO8601DateString('15 January 2024')).toBe(false);
      });

      it('rejects Unix timestamps', () => {
        expect(isISO8601DateString('1705276800')).toBe(false);
        expect(isISO8601DateString('1705276800000')).toBe(false);
      });

      it('rejects incomplete dates', () => {
        expect(isISO8601DateString('2024-01')).toBe(false);
        expect(isISO8601DateString('2024')).toBe(false);
      });

      it('rejects invalid time formats', () => {
        expect(isISO8601DateString('2024-01-15T10:30')).toBe(false);
        expect(isISO8601DateString('2024-01-15 10:30:00')).toBe(false);
      });

      it('rejects empty and null-ish strings', () => {
        expect(isISO8601DateString('')).toBe(false);
        expect(isISO8601DateString('null')).toBe(false);
        expect(isISO8601DateString('undefined')).toBe(false);
      });
    });
  });

  describe('safeParseISO8601Date', () => {
    describe('valid dates (AC-3)', () => {
      it('parses date only format', () => {
        const result = safeParseISO8601Date('2024-01-15');
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.value).toBeInstanceOf(Date);
          // Date-only strings are parsed as UTC midnight
          expect(result.value.getUTCFullYear()).toBe(2024);
          expect(result.value.getUTCMonth()).toBe(0); // January
          expect(result.value.getUTCDate()).toBe(15);
        }
      });

      it('parses datetime with Z timezone', () => {
        const result = safeParseISO8601Date('2024-01-15T10:30:00Z');
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.value).toBeInstanceOf(Date);
          expect(result.value.getUTCHours()).toBe(10);
          expect(result.value.getUTCMinutes()).toBe(30);
        }
      });

      it('parses datetime with milliseconds', () => {
        const result = safeParseISO8601Date('2024-01-15T10:30:00.123Z');
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.value.getUTCMilliseconds()).toBe(123);
        }
      });

      it('parses datetime with offset timezone', () => {
        const result = safeParseISO8601Date('2024-01-15T10:30:00+05:00');
        expect(result.success).toBe(true);
        if (result.success) {
          // UTC time would be 05:30
          expect(result.value.getUTCHours()).toBe(5);
        }
      });
    });

    describe('invalid dates (AC-4)', () => {
      it('rejects null/undefined with error message', () => {
        const result1 = safeParseISO8601Date(null);
        expect(result1.success).toBe(false);
        if (!result1.success) {
          expect(result1.error).toBe('date is required');
        }

        const result2 = safeParseISO8601Date(undefined);
        expect(result2.success).toBe(false);
        if (!result2.success) {
          expect(result2.error).toBe('date is required');
        }
      });

      it('rejects empty string', () => {
        const result = safeParseISO8601Date('');
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error).toBe('date is required');
        }
      });

      it('rejects non-string values', () => {
        const result = safeParseISO8601Date(12345);
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error).toContain('ISO 8601');
        }
      });

      it('rejects US date format with clear error (AC-2)', () => {
        const result = safeParseISO8601Date('01/15/2024', { fieldName: 'dateFrom' });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error).toBe(
            'dateFrom must be in ISO 8601 format (e.g., 2024-01-15 or 2024-01-15T10:30:00Z)'
          );
        }
      });

      it('rejects natural language dates with clear error', () => {
        const result = safeParseISO8601Date('January 15, 2024', { fieldName: 'startDate' });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error).toContain('startDate');
          expect(result.error).toContain('ISO 8601');
        }
      });

      it('rejects malformed dates that produce Invalid Date', () => {
        // A date string that regex allows but Date() cannot parse
        // Note: JavaScript's Date normalizes many "invalid" dates (e.g., Feb 30 -> Mar 1)
        // This tests the isNaN check for dates that truly fail to parse
        const result = safeParseISO8601Date('2024-00-15');
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error).toBe('date is not a valid date');
        }
      });

      it('rejects invalid month (month 13)', () => {
        // Month 13 is rejected by regex before parsing
        const result = safeParseISO8601Date('2024-13-15');
        expect(result.success).toBe(false);
      });
    });

    describe('custom field names', () => {
      it('uses custom field name in error messages', () => {
        const result = safeParseISO8601Date('invalid', { fieldName: 'dateFrom' });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error).toContain('dateFrom');
        }
      });

      it('uses custom field name for required error', () => {
        const result = safeParseISO8601Date('', { fieldName: 'endDate' });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error).toBe('endDate is required');
        }
      });
    });

    describe('date range constraints', () => {
      it('respects min date constraint', () => {
        const minDate = new Date('2024-01-01');
        const result = safeParseISO8601Date('2023-12-31', { min: minDate });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error).toContain('must be after');
        }
      });

      it('respects max date constraint', () => {
        const maxDate = new Date('2024-01-01');
        const result = safeParseISO8601Date('2024-01-02', { max: maxDate });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error).toContain('must be before');
        }
      });

      it('rejects future dates when allowFuture is false', () => {
        const futureDate = new Date();
        futureDate.setFullYear(futureDate.getFullYear() + 1);
        const futureStr = futureDate.toISOString().split('T')[0];

        const result = safeParseISO8601Date(futureStr, { allowFuture: false });
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error).toContain('cannot be in the future');
        }
      });
    });
  });

  describe('safeParseISO8601DateOptional', () => {
    it('returns null for null/undefined/empty values', () => {
      expect(safeParseISO8601DateOptional(null)).toBeNull();
      expect(safeParseISO8601DateOptional(undefined)).toBeNull();
      expect(safeParseISO8601DateOptional('')).toBeNull();
    });

    it('validates non-empty values', () => {
      const result = safeParseISO8601DateOptional('2024-01-15');
      expect(result).not.toBeNull();
      expect(result?.success).toBe(true);
    });

    it('returns error for invalid non-empty values', () => {
      const result = safeParseISO8601DateOptional('01/15/2024', { fieldName: 'dateFrom' });
      expect(result).not.toBeNull();
      expect(result?.success).toBe(false);
      if (result && !result.success) {
        expect(result.error).toContain('dateFrom');
      }
    });
  });

  describe('API integration pattern (AC-1, AC-2)', () => {
    it('provides consistent validation pattern for API handlers', () => {
      // Simulating API handler validation pattern
      const dateFromParam = '01/15/2024'; // Invalid US format

      const result = safeParseISO8601DateOptional(dateFromParam, { fieldName: 'dateFrom' });

      // Pattern used in API handlers:
      if (result && !result.success) {
        // This would return ApiError.badRequest(result.error)
        expect(result.error).toBe(
          'dateFrom must be in ISO 8601 format (e.g., 2024-01-15 or 2024-01-15T10:30:00Z)'
        );
      } else {
        fail('Expected validation to fail for invalid date format');
      }
    });

    it('handles valid optional parameters correctly', () => {
      const dateFromParam = '2024-01-15';

      const result = safeParseISO8601DateOptional(dateFromParam, { fieldName: 'dateFrom' });

      if (result && result.success) {
        expect(result.value).toBeInstanceOf(Date);
      } else {
        fail('Expected validation to succeed for valid date format');
      }
    });

    it('handles missing optional parameters correctly', () => {
      const dateFromParam = null;

      const result = safeParseISO8601DateOptional(dateFromParam, { fieldName: 'dateFrom' });

      // Null result means parameter was not provided - this is valid for optional params
      expect(result).toBeNull();
    });
  });
});
