/**
 * Tests for instrumentation.ts startup behavior
 *
 * These tests verify that environment validation runs at server startup
 * via the Next.js instrumentation hook.
 */

import { _resetEnvValidation, hasValidatedEnv } from '@/lib/env';

// Store original env
const originalEnv = { ...process.env };

describe('instrumentation', () => {
  beforeEach(() => {
    _resetEnvValidation();
    // Reset mocks
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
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

  it('exports a register function', async () => {
    const instrumentation = await import('@/instrumentation');
    expect(typeof instrumentation.register).toBe('function');
  });

  it('register function is async', async () => {
    setupValidEnv();
    process.env.NEXT_RUNTIME = 'nodejs';

    const instrumentation = await import('@/instrumentation');
    const result = instrumentation.register();

    expect(result).toBeInstanceOf(Promise);
    await result;
  });

  it('validates environment when NEXT_RUNTIME is nodejs', async () => {
    setupValidEnv();
    process.env.NEXT_RUNTIME = 'nodejs';

    // Spy on console.log to verify message
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

    const instrumentation = await import('@/instrumentation');
    await instrumentation.register();

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('Environment validation passed')
    );

    consoleSpy.mockRestore();
  });

  it('does not validate when NEXT_RUNTIME is not nodejs', async () => {
    setupValidEnv();
    process.env.NEXT_RUNTIME = 'edge';
    _resetEnvValidation();

    const instrumentation = await import('@/instrumentation');
    await instrumentation.register();

    // Validation should not have run
    expect(hasValidatedEnv()).toBe(false);
  });

  it('does not validate when NEXT_RUNTIME is undefined', async () => {
    setupValidEnv();
    delete process.env.NEXT_RUNTIME;
    _resetEnvValidation();

    const instrumentation = await import('@/instrumentation');
    await instrumentation.register();

    // Validation should not have run
    expect(hasValidatedEnv()).toBe(false);
  });

  it('throws when required env vars are missing in development', async () => {
    // Clear required env vars
    delete process.env.DATABASE_URL;
    delete process.env.AUTH_SECRET;
    delete process.env.REDIS_URL;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.SKIP_ENV_VALIDATION;
    process.env.NEXT_RUNTIME = 'nodejs';
    // NODE_ENV is typically 'test' in test environment

    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

    const instrumentation = await import('@/instrumentation');

    await expect(instrumentation.register()).rejects.toThrow('Missing required environment variables');

    consoleSpy.mockRestore();
  });

  it('logs error message when validation fails', async () => {
    delete process.env.DATABASE_URL;
    delete process.env.AUTH_SECRET;
    delete process.env.REDIS_URL;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.SKIP_ENV_VALIDATION;
    process.env.NEXT_RUNTIME = 'nodejs';

    const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

    const instrumentation = await import('@/instrumentation');

    try {
      await instrumentation.register();
    } catch {
      // Expected
    }

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('Environment validation failed')
    );

    consoleSpy.mockRestore();
  });
});
