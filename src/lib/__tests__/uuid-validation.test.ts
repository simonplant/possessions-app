/**
 * Tests for UUID validation utility
 *
 * SEC-015: Add UUID validation on query parameters
 *
 * These tests verify:
 * - Valid UUID v4 format accepted (AC-3)
 * - Invalid UUIDs rejected with appropriate error (AC-2)
 * - Missing/empty values handled correctly
 * - Type coercion handled safely
 */

import { isValidUUID, validateUUID, assertValidUUID } from '../uuid-validation';

describe('UUID Validation', () => {
  describe('isValidUUID', () => {
    describe('valid UUIDs (AC-3: Valid UUID formats: standard UUID v4)', () => {
      it('accepts valid UUID v4 lowercase', () => {
        expect(isValidUUID('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
      });

      it('accepts valid UUID v4 uppercase', () => {
        expect(isValidUUID('550E8400-E29B-41D4-A716-446655440000')).toBe(true);
      });

      it('accepts valid UUID v4 mixed case', () => {
        expect(isValidUUID('550e8400-E29B-41d4-A716-446655440000')).toBe(true);
      });

      it('accepts all zeros UUID', () => {
        expect(isValidUUID('00000000-0000-0000-0000-000000000000')).toBe(true);
      });

      it('accepts all Fs UUID', () => {
        expect(isValidUUID('ffffffff-ffff-ffff-ffff-ffffffffffff')).toBe(true);
      });
    });

    describe('invalid UUIDs (AC-2: Invalid UUIDs return 400 error)', () => {
      it('rejects empty string', () => {
        expect(isValidUUID('')).toBe(false);
      });

      it('rejects null', () => {
        expect(isValidUUID(null)).toBe(false);
      });

      it('rejects undefined', () => {
        expect(isValidUUID(undefined)).toBe(false);
      });

      it('rejects number', () => {
        expect(isValidUUID(123)).toBe(false);
      });

      it('rejects object', () => {
        expect(isValidUUID({})).toBe(false);
      });

      it('rejects array', () => {
        expect(isValidUUID([])).toBe(false);
      });

      it('rejects UUID without dashes', () => {
        expect(isValidUUID('550e8400e29b41d4a716446655440000')).toBe(false);
      });

      it('rejects UUID with wrong number of characters', () => {
        expect(isValidUUID('550e8400-e29b-41d4-a716-44665544000')).toBe(false);
      });

      it('rejects UUID with extra characters', () => {
        expect(isValidUUID('550e8400-e29b-41d4-a716-4466554400000')).toBe(false);
      });

      it('rejects UUID with invalid characters', () => {
        expect(isValidUUID('550e8400-e29b-41d4-a716-44665544000g')).toBe(false);
      });

      it('rejects UUID with spaces', () => {
        expect(isValidUUID('550e8400 e29b 41d4 a716 446655440000')).toBe(false);
      });

      it('rejects UUID with wrong dash positions', () => {
        expect(isValidUUID('550e840-0e29b-41d4-a716-446655440000')).toBe(false);
      });

      it('rejects random string', () => {
        expect(isValidUUID('not-a-valid-uuid')).toBe(false);
      });

      it('rejects SQL injection attempt', () => {
        expect(isValidUUID("'; DROP TABLE items; --")).toBe(false);
      });

      it('rejects path traversal attempt', () => {
        expect(isValidUUID('../../../etc/passwd')).toBe(false);
      });

      it('rejects numeric ID', () => {
        expect(isValidUUID('12345')).toBe(false);
      });
    });
  });

  describe('validateUUID', () => {
    describe('valid input', () => {
      it('returns valid result for valid UUID', () => {
        const result = validateUUID('550e8400-e29b-41d4-a716-446655440000');
        expect(result.valid).toBe(true);
        if (result.valid) {
          expect(result.value).toBe('550e8400-e29b-41d4-a716-446655440000');
        }
      });
    });

    describe('invalid input with custom param name', () => {
      it('returns error for empty string', () => {
        const result = validateUUID('', 'itemId');
        expect(result.valid).toBe(false);
        if (!result.valid) {
          expect(result.error).toBe('Missing required parameter: itemId');
        }
      });

      it('returns error for null', () => {
        const result = validateUUID(null, 'containerId');
        expect(result.valid).toBe(false);
        if (!result.valid) {
          expect(result.error).toBe('Missing required parameter: containerId');
        }
      });

      it('returns error for undefined', () => {
        const result = validateUUID(undefined, 'locationId');
        expect(result.valid).toBe(false);
        if (!result.valid) {
          expect(result.error).toBe('Missing required parameter: locationId');
        }
      });

      it('returns error for non-string type', () => {
        const result = validateUUID(123, 'id');
        expect(result.valid).toBe(false);
        if (!result.valid) {
          expect(result.error).toBe('Invalid id: must be a string');
        }
      });

      it('returns error for invalid UUID format', () => {
        const result = validateUUID('not-a-uuid', 'locationId');
        expect(result.valid).toBe(false);
        if (!result.valid) {
          expect(result.error).toBe('Invalid locationId: must be a valid UUID');
        }
      });
    });

    describe('default param name', () => {
      it('uses "id" as default param name', () => {
        const result = validateUUID('invalid');
        expect(result.valid).toBe(false);
        if (!result.valid) {
          expect(result.error).toBe('Invalid id: must be a valid UUID');
        }
      });
    });
  });

  describe('assertValidUUID', () => {
    it('does not throw for valid UUID', () => {
      expect(() => {
        assertValidUUID('550e8400-e29b-41d4-a716-446655440000');
      }).not.toThrow();
    });

    it('throws for invalid UUID', () => {
      expect(() => {
        assertValidUUID('invalid-uuid', 'itemId');
      }).toThrow('Invalid itemId: must be a valid UUID');
    });

    it('throws for missing value', () => {
      expect(() => {
        assertValidUUID(null, 'containerId');
      }).toThrow('Missing required parameter: containerId');
    });

    it('throws for non-string type', () => {
      expect(() => {
        assertValidUUID(42, 'id');
      }).toThrow('Invalid id: must be a string');
    });
  });

  describe('Security: Injection prevention (AC-1: UUID parameters validated before use)', () => {
    const injectionAttempts = [
      { name: 'SQL injection (single quote)', value: "'" },
      { name: 'SQL injection (drop table)', value: "'; DROP TABLE users; --" },
      { name: 'SQL injection (union)', value: "' UNION SELECT * FROM users --" },
      { name: 'NoSQL injection', value: '{ "$gt": "" }' },
      { name: 'Path traversal', value: '../../../etc/passwd' },
      { name: 'Null byte injection', value: 'abc\0def' },
      { name: 'XSS attempt', value: '<script>alert(1)</script>' },
      { name: 'Command injection', value: '; ls -la' },
      { name: 'Template injection', value: '{{7*7}}' },
      { name: 'LDAP injection', value: '*)(uid=*))(|(uid=*' },
    ];

    it.each(injectionAttempts)('rejects $name', ({ value }) => {
      expect(isValidUUID(value)).toBe(false);
      const result = validateUUID(value);
      expect(result.valid).toBe(false);
    });
  });
});
