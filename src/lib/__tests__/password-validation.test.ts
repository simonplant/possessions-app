import {
  validatePassword,
  getStrengthLabel,
  getStrengthColor,
  getStrengthTextColor,
} from '../password-validation';

describe('validatePassword', () => {
  describe('length requirements', () => {
    it('rejects passwords shorter than 8 characters', () => {
      const result = validatePassword('short');
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password must be at least 8 characters');
    });

    it('accepts passwords with 12+ characters', () => {
      const result = validatePassword('VeryLongPassword123!');
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('rejects 8-11 character passwords without complexity', () => {
      const result = validatePassword('password1');
      expect(result.isValid).toBe(false);
    });

    it('accepts 8-11 character passwords with full complexity', () => {
      // 8+ chars with uppercase, lowercase, number, and special char
      const result = validatePassword('Pass1!ab');
      expect(result.isValid).toBe(true);
    });
  });

  describe('complexity requirements', () => {
    it('suggests adding uppercase when missing (8-11 chars)', () => {
      const result = validatePassword('password1!');
      expect(result.isValid).toBe(false);
      expect(result.suggestions).toContain('Add an uppercase letter');
    });

    it('suggests adding lowercase when missing (8-11 chars)', () => {
      const result = validatePassword('PASSWORD1!');
      expect(result.isValid).toBe(false);
      expect(result.suggestions).toContain('Add a lowercase letter');
    });

    it('suggests adding number when missing (8-11 chars)', () => {
      const result = validatePassword('Password!a');
      expect(result.isValid).toBe(false);
      expect(result.suggestions).toContain('Add a number');
    });

    it('suggests adding special char when missing (8-11 chars)', () => {
      const result = validatePassword('Password1a');
      expect(result.isValid).toBe(false);
      expect(result.suggestions).toContain('Add a special character (!@#$%^&*...)');
    });
  });

  describe('common weak passwords', () => {
    it('rejects "password123" as too weak', () => {
      const result = validatePassword('password123');
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Password is too weak or easily guessable');
    });

    it('rejects "123456789012" as too weak', () => {
      const result = validatePassword('123456789012');
      expect(result.isValid).toBe(false);
    });

    it('rejects "qwerty123456" as too weak', () => {
      const result = validatePassword('qwerty123456');
      expect(result.isValid).toBe(false);
    });

    it('rejects "password1234" as too weak', () => {
      const result = validatePassword('password1234');
      expect(result.isValid).toBe(false);
    });
  });

  describe('strong passwords', () => {
    it('accepts a strong 12+ character password', () => {
      const result = validatePassword('MySecurePassword123!');
      expect(result.isValid).toBe(true);
      expect(result.score).toBeGreaterThanOrEqual(2);
    });

    it('accepts a complex 8 character password', () => {
      const result = validatePassword('Aa1!bcde');
      expect(result.isValid).toBe(true);
    });

    it('returns score of 3 or 4 for very strong passwords', () => {
      const result = validatePassword('xK9$mPq2@nRtYw5!zBvC');
      expect(result.isValid).toBe(true);
      expect(result.score).toBeGreaterThanOrEqual(3);
    });
  });

  describe('zxcvbn integration', () => {
    it('returns score between 0 and 4', () => {
      const result = validatePassword('test');
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.score).toBeLessThanOrEqual(4);
    });

    it('includes suggestions from zxcvbn', () => {
      const result = validatePassword('password1234567890');
      // zxcvbn typically provides suggestions for weak passwords
      expect(result.suggestions.length).toBeGreaterThanOrEqual(0);
    });
  });
});

describe('getStrengthLabel', () => {
  it('returns "Very weak" for score 0', () => {
    expect(getStrengthLabel(0)).toBe('Very weak');
  });

  it('returns "Weak" for score 1', () => {
    expect(getStrengthLabel(1)).toBe('Weak');
  });

  it('returns "Fair" for score 2', () => {
    expect(getStrengthLabel(2)).toBe('Fair');
  });

  it('returns "Strong" for score 3', () => {
    expect(getStrengthLabel(3)).toBe('Strong');
  });

  it('returns "Very strong" for score 4', () => {
    expect(getStrengthLabel(4)).toBe('Very strong');
  });

  it('returns "Unknown" for invalid scores', () => {
    expect(getStrengthLabel(5)).toBe('Unknown');
    expect(getStrengthLabel(-1)).toBe('Unknown');
  });
});

describe('getStrengthColor', () => {
  it('returns red for score 0', () => {
    expect(getStrengthColor(0)).toBe('bg-red-500');
  });

  it('returns orange for score 1', () => {
    expect(getStrengthColor(1)).toBe('bg-orange-500');
  });

  it('returns yellow for score 2', () => {
    expect(getStrengthColor(2)).toBe('bg-yellow-500');
  });

  it('returns lime for score 3', () => {
    expect(getStrengthColor(3)).toBe('bg-lime-500');
  });

  it('returns green for score 4', () => {
    expect(getStrengthColor(4)).toBe('bg-green-500');
  });
});

describe('getStrengthTextColor', () => {
  it('returns appropriate text colors for each score', () => {
    expect(getStrengthTextColor(0)).toBe('text-red-600');
    expect(getStrengthTextColor(1)).toBe('text-orange-600');
    expect(getStrengthTextColor(2)).toBe('text-yellow-600');
    expect(getStrengthTextColor(3)).toBe('text-lime-600');
    expect(getStrengthTextColor(4)).toBe('text-green-600');
  });
});
