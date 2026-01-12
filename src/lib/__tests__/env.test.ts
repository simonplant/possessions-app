/**
 * Tests for environment variable validation
 *
 * These tests verify:
 * - Server fails to start if DATABASE_URL is missing
 * - Server fails to start if AUTH_SECRET is missing
 * - Error message clearly states which variable is missing
 * - Optional variables (GOOGLE_CLIENT_ID) don't cause startup failure
 * - Build process succeeds with SKIP_ENV_VALIDATION=true
 * - Validation runs once at startup, not on every request
 */

import {
  validateEnv,
  getEnv,
  isEnvValid,
  hasValidatedEnv,
  getMissingRequiredVars,
  EnvValidationError,
  WeakAuthSecretError,
  REQUIRED_SERVER_VARS,
  OPTIONAL_SERVER_VARS,
  _resetEnvValidation,
  env,
} from '../env';

describe('env validation', () => {
  // Store original env values
  const originalEnv = { ...process.env };

  beforeEach(() => {
    // Reset validation state before each test
    _resetEnvValidation();
    // Reset to original env
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    // Restore original env
    process.env = originalEnv;
    _resetEnvValidation();
  });

  /**
   * Helper to set up a valid environment
   */
  function setupValidEnv() {
    process.env.DATABASE_URL = 'postgres://test:test@localhost:5432/test';
    process.env.AUTH_SECRET = 'test-secret-at-least-32-characters';
    process.env.REDIS_URL = 'redis://localhost:6379';
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test-key';
    delete process.env.SKIP_ENV_VALIDATION;
  }

  /**
   * Helper to clear all required env vars
   */
  function clearRequiredEnv() {
    delete process.env.DATABASE_URL;
    delete process.env.AUTH_SECRET;
    delete process.env.REDIS_URL;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.SKIP_ENV_VALIDATION;
  }

  describe('required variables', () => {
    it('fails if DATABASE_URL is missing', () => {
      clearRequiredEnv();
      process.env.AUTH_SECRET = 'test-secret';
      process.env.REDIS_URL = 'redis://localhost:6379';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      expect(() => validateEnv()).toThrow(EnvValidationError);
      expect(() => validateEnv()).toThrow('DATABASE_URL');
    });

    it('fails if AUTH_SECRET is missing', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';
      process.env.REDIS_URL = 'redis://localhost:6379';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      expect(() => validateEnv()).toThrow(EnvValidationError);
      expect(() => validateEnv()).toThrow('AUTH_SECRET');
    });

    it('fails if REDIS_URL is missing', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';
      process.env.AUTH_SECRET = 'test-secret';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      expect(() => validateEnv()).toThrow(EnvValidationError);
      expect(() => validateEnv()).toThrow('REDIS_URL');
    });

    it('fails if ANTHROPIC_API_KEY is missing', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';
      process.env.AUTH_SECRET = 'test-secret';
      process.env.REDIS_URL = 'redis://localhost:6379';

      expect(() => validateEnv()).toThrow(EnvValidationError);
      expect(() => validateEnv()).toThrow('ANTHROPIC_API_KEY');
    });

    it('lists all missing variables when multiple are missing', () => {
      clearRequiredEnv();

      try {
        validateEnv();
        fail('Expected EnvValidationError');
      } catch (error) {
        expect(error).toBeInstanceOf(EnvValidationError);
        const envError = error as EnvValidationError;
        expect(envError.missingVars).toContain('DATABASE_URL');
        expect(envError.missingVars).toContain('AUTH_SECRET');
        expect(envError.missingVars).toContain('REDIS_URL');
        expect(envError.missingVars).toContain('ANTHROPIC_API_KEY');
      }
    });

    it('includes all required variables', () => {
      expect(REQUIRED_SERVER_VARS).toContain('DATABASE_URL');
      expect(REQUIRED_SERVER_VARS).toContain('AUTH_SECRET');
      expect(REQUIRED_SERVER_VARS).toContain('REDIS_URL');
      expect(REQUIRED_SERVER_VARS).toContain('ANTHROPIC_API_KEY');
    });
  });

  describe('AUTH_SECRET validation', () => {
    it('fails if AUTH_SECRET equals default placeholder value', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';
      process.env.AUTH_SECRET = 'your_secret_key_here';
      process.env.REDIS_URL = 'redis://localhost:6379';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      expect(() => validateEnv()).toThrow(WeakAuthSecretError);
      expect(() => validateEnv()).toThrow('default placeholder value');
    });

    it('fails if AUTH_SECRET is less than 32 characters', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';
      process.env.AUTH_SECRET = 'short-secret'; // 12 characters
      process.env.REDIS_URL = 'redis://localhost:6379';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      expect(() => validateEnv()).toThrow(WeakAuthSecretError);
      expect(() => validateEnv()).toThrow('at least 32 characters');
    });

    it('fails if AUTH_SECRET is exactly 31 characters', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';
      process.env.AUTH_SECRET = 'a'.repeat(31); // 31 characters
      process.env.REDIS_URL = 'redis://localhost:6379';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      expect(() => validateEnv()).toThrow(WeakAuthSecretError);
    });

    it('succeeds if AUTH_SECRET is exactly 32 characters', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';
      process.env.AUTH_SECRET = 'a'.repeat(32); // 32 characters
      process.env.REDIS_URL = 'redis://localhost:6379';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      expect(() => validateEnv()).not.toThrow();
    });

    it('succeeds if AUTH_SECRET is longer than 32 characters', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';
      process.env.AUTH_SECRET = 'this-is-a-very-long-secret-that-is-definitely-more-than-32-characters';
      process.env.REDIS_URL = 'redis://localhost:6379';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      expect(() => validateEnv()).not.toThrow();
    });

    it('error message includes generation instructions', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';
      process.env.AUTH_SECRET = 'short';
      process.env.REDIS_URL = 'redis://localhost:6379';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      try {
        validateEnv();
        fail('Expected WeakAuthSecretError');
      } catch (error) {
        expect(error).toBeInstanceOf(WeakAuthSecretError);
        expect((error as Error).message).toContain('openssl rand -base64 32');
      }
    });

    it('WeakAuthSecretError has reason property for default_value', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';
      process.env.AUTH_SECRET = 'your_secret_key_here';
      process.env.REDIS_URL = 'redis://localhost:6379';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      try {
        validateEnv();
        fail('Expected WeakAuthSecretError');
      } catch (error) {
        expect(error).toBeInstanceOf(WeakAuthSecretError);
        expect((error as WeakAuthSecretError).reason).toBe('default_value');
      }
    });

    it('WeakAuthSecretError has reason property for too_short', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';
      process.env.AUTH_SECRET = 'short-secret';
      process.env.REDIS_URL = 'redis://localhost:6379';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      try {
        validateEnv();
        fail('Expected WeakAuthSecretError');
      } catch (error) {
        expect(error).toBeInstanceOf(WeakAuthSecretError);
        expect((error as WeakAuthSecretError).reason).toBe('too_short');
      }
    });

    it('skips AUTH_SECRET validation when SKIP_ENV_VALIDATION=true', () => {
      clearRequiredEnv();
      process.env.SKIP_ENV_VALIDATION = 'true';

      // Even with weak secret, validation is skipped during build
      expect(() => validateEnv()).not.toThrow();
    });
  });

  describe('error messages', () => {
    it('error message clearly states which variable is missing', () => {
      clearRequiredEnv();
      process.env.AUTH_SECRET = 'test-secret';
      process.env.REDIS_URL = 'redis://localhost:6379';
      process.env.ANTHROPIC_API_KEY = 'sk-ant-test';

      try {
        validateEnv();
        fail('Expected EnvValidationError');
      } catch (error) {
        const envError = error as EnvValidationError;
        expect(envError.message).toContain('Missing required environment variables:');
        expect(envError.message).toContain('DATABASE_URL');
        expect(envError.message).toContain('.env.local');
      }
    });

    it('error message includes setup instructions', () => {
      clearRequiredEnv();

      try {
        validateEnv();
        fail('Expected EnvValidationError');
      } catch (error) {
        const envError = error as EnvValidationError;
        expect(envError.message).toContain('Please set these in your .env.local file');
        expect(envError.message).toContain('.env.example');
      }
    });

    it('EnvValidationError has name property', () => {
      clearRequiredEnv();

      try {
        validateEnv();
        fail('Expected EnvValidationError');
      } catch (error) {
        expect(error).toBeInstanceOf(EnvValidationError);
        expect((error as Error).name).toBe('EnvValidationError');
      }
    });
  });

  describe('optional variables', () => {
    it('does not fail when GOOGLE_CLIENT_ID is missing', () => {
      setupValidEnv();
      delete process.env.GOOGLE_CLIENT_ID;

      expect(() => validateEnv()).not.toThrow();
    });

    it('does not fail when GOOGLE_CLIENT_SECRET is missing', () => {
      setupValidEnv();
      delete process.env.GOOGLE_CLIENT_SECRET;

      expect(() => validateEnv()).not.toThrow();
    });

    it('does not fail when APPLE_CLIENT_ID is missing', () => {
      setupValidEnv();
      delete process.env.APPLE_CLIENT_ID;

      expect(() => validateEnv()).not.toThrow();
    });

    it('does not fail when STRIPE_SECRET_KEY is missing', () => {
      setupValidEnv();
      delete process.env.STRIPE_SECRET_KEY;

      expect(() => validateEnv()).not.toThrow();
    });

    it('includes optional variables in config when present', () => {
      setupValidEnv();
      process.env.GOOGLE_CLIENT_ID = 'google-client-id';
      process.env.STRIPE_SECRET_KEY = 'sk_test_stripe';

      const config = validateEnv();
      expect(config.GOOGLE_CLIENT_ID).toBe('google-client-id');
      expect(config.STRIPE_SECRET_KEY).toBe('sk_test_stripe');
    });

    it('includes all expected optional variables', () => {
      expect(OPTIONAL_SERVER_VARS).toContain('GOOGLE_CLIENT_ID');
      expect(OPTIONAL_SERVER_VARS).toContain('GOOGLE_CLIENT_SECRET');
      expect(OPTIONAL_SERVER_VARS).toContain('APPLE_CLIENT_ID');
      expect(OPTIONAL_SERVER_VARS).toContain('STRIPE_SECRET_KEY');
      expect(OPTIONAL_SERVER_VARS).toContain('NEXT_PUBLIC_APP_URL');
    });
  });

  describe('SKIP_ENV_VALIDATION', () => {
    it('skips validation when SKIP_ENV_VALIDATION=true', () => {
      clearRequiredEnv();
      process.env.SKIP_ENV_VALIDATION = 'true';

      expect(() => validateEnv()).not.toThrow();
    });

    it('returns mock config when SKIP_ENV_VALIDATION=true', () => {
      clearRequiredEnv();
      process.env.SKIP_ENV_VALIDATION = 'true';

      const config = validateEnv();
      expect(config.DATABASE_URL).toBeDefined();
      expect(config.AUTH_SECRET).toBeDefined();
      expect(config.REDIS_URL).toBeDefined();
      expect(config.ANTHROPIC_API_KEY).toBeDefined();
    });

    it('does not skip validation when SKIP_ENV_VALIDATION is not set', () => {
      clearRequiredEnv();
      delete process.env.SKIP_ENV_VALIDATION;

      expect(() => validateEnv()).toThrow(EnvValidationError);
    });

    it('does not skip validation when SKIP_ENV_VALIDATION=false', () => {
      clearRequiredEnv();
      process.env.SKIP_ENV_VALIDATION = 'false';

      expect(() => validateEnv()).toThrow(EnvValidationError);
    });
  });

  describe('singleton validation', () => {
    it('validates only once via getEnv()', () => {
      setupValidEnv();

      expect(hasValidatedEnv()).toBe(false);

      // First call validates
      const config1 = getEnv();
      expect(hasValidatedEnv()).toBe(true);

      // Second call returns cached
      const config2 = getEnv();
      expect(config1).toBe(config2);
    });

    it('caches the validated config', () => {
      setupValidEnv();

      const config1 = getEnv();
      // Even if env changes, cached config is returned
      process.env.DATABASE_URL = 'changed-url';
      const config2 = getEnv();

      expect(config2.DATABASE_URL).toBe(config1.DATABASE_URL);
      expect(config2.DATABASE_URL).not.toBe('changed-url');
    });

    it('_resetEnvValidation resets the validation state', () => {
      setupValidEnv();

      getEnv();
      expect(hasValidatedEnv()).toBe(true);

      _resetEnvValidation();
      expect(hasValidatedEnv()).toBe(false);
    });
  });

  describe('helper functions', () => {
    it('isEnvValid returns true when all required vars are present', () => {
      setupValidEnv();
      expect(isEnvValid()).toBe(true);
    });

    it('isEnvValid returns false when required vars are missing', () => {
      clearRequiredEnv();
      expect(isEnvValid()).toBe(false);
    });

    it('getMissingRequiredVars returns list of missing vars', () => {
      clearRequiredEnv();
      process.env.DATABASE_URL = 'postgres://test@localhost:5432/test';

      const missing = getMissingRequiredVars();
      expect(missing).not.toContain('DATABASE_URL');
      expect(missing).toContain('AUTH_SECRET');
      expect(missing).toContain('REDIS_URL');
      expect(missing).toContain('ANTHROPIC_API_KEY');
    });

    it('getMissingRequiredVars returns empty array when all present', () => {
      setupValidEnv();
      const missing = getMissingRequiredVars();
      expect(missing).toHaveLength(0);
    });
  });

  describe('env convenience accessors', () => {
    it('env.DATABASE_URL returns validated value', () => {
      setupValidEnv();
      expect(env.DATABASE_URL).toBe(process.env.DATABASE_URL);
    });

    it('env accessors trigger validation', () => {
      setupValidEnv();
      _resetEnvValidation();

      expect(hasValidatedEnv()).toBe(false);
      // Access triggers validation
      void env.DATABASE_URL;
      expect(hasValidatedEnv()).toBe(true);
    });

    it('NEXT_PUBLIC_APP_URL defaults to localhost', () => {
      setupValidEnv();
      delete process.env.NEXT_PUBLIC_APP_URL;

      const config = validateEnv();
      expect(config.NEXT_PUBLIC_APP_URL).toBe('http://localhost:3000');
    });
  });

  describe('valid configuration', () => {
    it('succeeds with all required variables present', () => {
      setupValidEnv();

      const config = validateEnv();

      expect(config.DATABASE_URL).toBe(process.env.DATABASE_URL);
      expect(config.AUTH_SECRET).toBe(process.env.AUTH_SECRET);
      expect(config.REDIS_URL).toBe(process.env.REDIS_URL);
      expect(config.ANTHROPIC_API_KEY).toBe(process.env.ANTHROPIC_API_KEY);
    });

    it('includes optional vars when provided', () => {
      setupValidEnv();
      process.env.GOOGLE_CLIENT_ID = 'google-id';
      process.env.NEXT_PUBLIC_ENABLE_HISTORY = 'true';

      const config = validateEnv();

      expect(config.GOOGLE_CLIENT_ID).toBe('google-id');
      expect(config.NEXT_PUBLIC_ENABLE_HISTORY).toBe('true');
    });
  });
});
