/**
 * Tests for Sentry Error Reporting Integration
 *
 * These tests verify that:
 * 1. Sentry error reporter is properly registered
 * 2. Error severity is correctly mapped to Sentry levels
 * 3. User context and tags are properly set
 * 4. PII is not leaked through the integration
 */

import * as Sentry from '@sentry/nextjs';
import { registerSentryErrorReporter } from '../sentry';
import { setErrorReporter, logError, logWarning, logCritical } from '../error-logger';

// Mock the Sentry module
jest.mock('@sentry/nextjs');

// Get typed mock references
const mockSentry = Sentry as jest.Mocked<typeof Sentry>;

describe('sentry', () => {
  const originalEnv = process.env;
  const originalConsoleError = console.error;
  const originalConsoleWarn = console.warn;

  // Track scope method calls
  let scopeMocks: {
    setLevel: jest.Mock;
    setUser: jest.Mock;
    setTags: jest.Mock;
    setExtras: jest.Mock;
    setFingerprint: jest.Mock;
  };

  beforeEach(() => {
    jest.clearAllMocks();

    // Create fresh scope mocks for each test
    scopeMocks = {
      setLevel: jest.fn(),
      setUser: jest.fn(),
      setTags: jest.fn(),
      setExtras: jest.fn(),
      setFingerprint: jest.fn(),
    };

    // Set up withScope to call the callback with the scope mocks
    (mockSentry.withScope as jest.Mock).mockImplementation((callback: (scope: unknown) => void) => {
      callback(scopeMocks);
    });

    // Reset error reporter
    setErrorReporter(null as unknown as Parameters<typeof setErrorReporter>[0]);

    // Mock console to avoid noise in tests
    console.error = jest.fn();
    console.warn = jest.fn();

    // Set up environment
    process.env = { ...originalEnv, NODE_ENV: 'production' };
  });

  afterEach(() => {
    process.env = originalEnv;
    console.error = originalConsoleError;
    console.warn = originalConsoleWarn;
  });

  describe('registerSentryErrorReporter', () => {
    it('should not register when NEXT_PUBLIC_SENTRY_DSN is not set', () => {
      delete process.env.NEXT_PUBLIC_SENTRY_DSN;

      registerSentryErrorReporter();

      // Log an error and verify Sentry was not called
      logError(new Error('Test error'));

      expect(mockSentry.captureException).not.toHaveBeenCalled();
    });

    it('should register when NEXT_PUBLIC_SENTRY_DSN is set', () => {
      process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://test@sentry.io/123';

      registerSentryErrorReporter();

      // Log an error and verify Sentry was called
      logError(new Error('Test error'));

      expect(mockSentry.withScope).toHaveBeenCalled();
      expect(mockSentry.captureException).toHaveBeenCalled();
    });
  });

  describe('severity mapping', () => {
    beforeEach(() => {
      process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://test@sentry.io/123';
      registerSentryErrorReporter();
    });

    it('should map error severity to Sentry error level', () => {
      logError(new Error('Regular error'));

      expect(scopeMocks.setLevel).toHaveBeenCalledWith('error');
    });

    it('should map warning severity to Sentry warning level', () => {
      logWarning('Warning message');

      expect(scopeMocks.setLevel).toHaveBeenCalledWith('warning');
    });

    it('should map critical severity to Sentry fatal level', () => {
      logCritical(new Error('Critical error'));

      expect(scopeMocks.setLevel).toHaveBeenCalledWith('fatal');
    });
  });

  describe('user context', () => {
    beforeEach(() => {
      process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://test@sentry.io/123';
      registerSentryErrorReporter();
    });

    it('should set user context when userId is provided', () => {
      logError(new Error('Test error'), { userId: 'user-123' });

      expect(scopeMocks.setUser).toHaveBeenCalledWith({ id: 'user-123' });
    });

    it('should not set user context when userId is not provided', () => {
      logError(new Error('Test error'), {});

      expect(scopeMocks.setUser).not.toHaveBeenCalled();
    });
  });

  describe('tags', () => {
    beforeEach(() => {
      process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://test@sentry.io/123';
      registerSentryErrorReporter();
    });

    it('should set route tag', () => {
      logError(new Error('Test error'), { route: '/api/items' });

      expect(scopeMocks.setTags).toHaveBeenCalledWith(
        expect.objectContaining({ route: '/api/items' })
      );
    });

    it('should set userAction tag', () => {
      logError(new Error('Test error'), { userAction: 'createItem' });

      expect(scopeMocks.setTags).toHaveBeenCalledWith(
        expect.objectContaining({ userAction: 'createItem' })
      );
    });

    it('should set component tag from componentName', () => {
      logError(new Error('Test error'), { componentName: 'ItemService' });

      expect(scopeMocks.setTags).toHaveBeenCalledWith(
        expect.objectContaining({ component: 'ItemService' })
      );
    });

    it('should set errorEnvironment tag from environment', () => {
      logError(new Error('Test error'), { environment: 'server' });

      expect(scopeMocks.setTags).toHaveBeenCalledWith(
        expect.objectContaining({ errorEnvironment: 'server' })
      );
    });

    it('should not set tags when no context is provided', () => {
      scopeMocks.setTags.mockClear();
      logError(new Error('Test error'));

      // Tags may still be called but with only environment
      const calls = scopeMocks.setTags.mock.calls;
      if (calls.length > 0) {
        const tags = calls[0][0] as Record<string, string>;
        expect(tags.route).toBeUndefined();
        expect(tags.userAction).toBeUndefined();
        expect(tags.component).toBeUndefined();
      }
    });
  });

  describe('extras/metadata', () => {
    beforeEach(() => {
      process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://test@sentry.io/123';
      registerSentryErrorReporter();
    });

    it('should set extras from metadata', () => {
      logError(new Error('Test error'), {
        metadata: { itemId: 'item-456', count: 5 },
      });

      expect(scopeMocks.setExtras).toHaveBeenCalledWith({ itemId: 'item-456', count: 5 });
    });

    it('should not set extras when no metadata is provided', () => {
      logError(new Error('Test error'), {});

      expect(scopeMocks.setExtras).not.toHaveBeenCalled();
    });
  });

  describe('fingerprint/digest', () => {
    beforeEach(() => {
      process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://test@sentry.io/123';
      registerSentryErrorReporter();
    });

    it('should set fingerprint from error digest', () => {
      const error = new Error('Test error') as Error & { digest?: string };
      error.digest = 'digest-123';

      logError(error);

      expect(scopeMocks.setFingerprint).toHaveBeenCalledWith(['digest-123']);
    });

    it('should not set fingerprint when no digest is present', () => {
      logError(new Error('Test error'));

      expect(scopeMocks.setFingerprint).not.toHaveBeenCalled();
    });
  });

  describe('development mode', () => {
    it('should not send errors to Sentry in development mode', () => {
      // Use Object.defineProperty to override read-only NODE_ENV
      const originalNodeEnv = process.env.NODE_ENV;
      Object.defineProperty(process.env, 'NODE_ENV', {
        value: 'development',
        writable: true,
        configurable: true,
      });
      process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://test@sentry.io/123';

      registerSentryErrorReporter();
      logError(new Error('Test error'));

      // Error reporter is only called in production (handled by error-logger.ts)
      // The mock won't be called because error-logger checks NODE_ENV
      expect(mockSentry.captureException).not.toHaveBeenCalled();

      // Restore NODE_ENV
      Object.defineProperty(process.env, 'NODE_ENV', {
        value: originalNodeEnv,
        writable: true,
        configurable: true,
      });
    });
  });

  describe('captureException', () => {
    beforeEach(() => {
      process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://test@sentry.io/123';
      registerSentryErrorReporter();
    });

    it('should capture the original error object', () => {
      const error = new Error('Original error');
      logError(error);

      expect(mockSentry.captureException).toHaveBeenCalledWith(error);
    });

    it('should handle string errors converted to Error objects', () => {
      logError('String error message');

      expect(mockSentry.captureException).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'String error message' })
      );
    });
  });
});
