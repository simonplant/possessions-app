import {
  logError,
  logWarning,
  logCritical,
  createErrorLogger,
  ErrorContext,
} from '../error-logger';

describe('error-logger', () => {
  const originalConsoleError = console.error;
  const originalConsoleWarn = console.warn;

  beforeEach(() => {
    console.error = jest.fn();
    console.warn = jest.fn();
  });

  afterEach(() => {
    console.error = originalConsoleError;
    console.warn = originalConsoleWarn;
  });

  describe('logError', () => {
    it('logs error with timestamp', () => {
      const error = new Error('Test error');
      const logged = logError(error);

      expect(logged.timestamp).toBeDefined();
      expect(new Date(logged.timestamp).getTime()).not.toBeNaN();
    });

    it('logs error with message and stack trace', () => {
      const error = new Error('Test error');
      const logged = logError(error);

      expect(logged.message).toBe('Test error');
      expect(logged.stack).toBeDefined();
      expect(logged.stack).toContain('Test error');
    });

    it('includes context in logged error', () => {
      const error = new Error('Test error');
      const context: ErrorContext = {
        userId: 'user-123',
        userAction: 'clicking_button',
        route: '/dashboard',
        componentName: 'DashboardButton',
      };

      const logged = logError(error, context);

      expect(logged.context.userId).toBe('user-123');
      expect(logged.context.userAction).toBe('clicking_button');
      expect(logged.context.route).toBe('/dashboard');
      expect(logged.context.componentName).toBe('DashboardButton');
    });

    it('handles string errors', () => {
      const logged = logError('String error message');

      expect(logged.message).toBe('String error message');
      expect(console.error).toHaveBeenCalled();
    });

    it('handles unknown error types', () => {
      const logged = logError({ weird: 'object' });

      expect(logged.message).toBe('[object Object]');
    });

    it('includes digest if present on error', () => {
      const error = new Error('Test error') as Error & { digest?: string };
      error.digest = 'error-digest-123';

      const logged = logError(error);

      expect(logged.digest).toBe('error-digest-123');
    });

    it('uses console.error for regular errors', () => {
      const error = new Error('Regular error');
      logError(error);

      expect(console.error).toHaveBeenCalled();
      expect(console.warn).not.toHaveBeenCalled();
    });

    it('includes metadata in context', () => {
      const error = new Error('Test error');
      const context: ErrorContext = {
        metadata: {
          itemId: 'item-456',
          attemptCount: 3,
        },
      };

      const logged = logError(error, context);

      expect(logged.context.metadata).toEqual({
        itemId: 'item-456',
        attemptCount: 3,
      });
    });

    it('defaults environment to server when window is undefined', () => {
      const error = new Error('Test error');
      const logged = logError(error);

      expect(logged.context.environment).toBe('server');
    });
  });

  describe('logWarning', () => {
    it('logs with warning severity', () => {
      const logged = logWarning('Warning message');

      expect(logged.severity).toBe('warning');
      expect(logged.message).toBe('Warning message');
    });

    it('uses console.warn', () => {
      logWarning('Warning message');

      expect(console.warn).toHaveBeenCalled();
      expect(console.error).not.toHaveBeenCalled();
    });

    it('includes context', () => {
      const logged = logWarning('Warning message', {
        userId: 'user-456',
        route: '/settings',
      });

      expect(logged.context.userId).toBe('user-456');
      expect(logged.context.route).toBe('/settings');
    });
  });

  describe('logCritical', () => {
    it('logs with critical severity', () => {
      const error = new Error('Critical error');
      const logged = logCritical(error);

      expect(logged.severity).toBe('critical');
    });

    it('uses console.error with separator lines', () => {
      const error = new Error('Critical error');
      logCritical(error);

      // Should be called 3 times: separator, message, separator
      expect(console.error).toHaveBeenCalledTimes(3);
    });
  });

  describe('severity detection', () => {
    it('detects critical errors from message patterns', () => {
      const databaseError = new Error('Database connection failed');
      const logged = logError(databaseError);

      expect(logged.severity).toBe('critical');
    });

    it('detects warning from network errors', () => {
      const networkError = new Error('Network timeout');
      const logged = logError(networkError);

      expect(logged.severity).toBe('warning');
    });

    it('defaults to error severity', () => {
      const genericError = new Error('Something went wrong');
      const logged = logError(genericError);

      expect(logged.severity).toBe('error');
    });

    it('respects explicit severity override', () => {
      const error = new Error('Network timeout');
      const logged = logError(error, {}, 'critical');

      expect(logged.severity).toBe('critical');
    });
  });

  describe('createErrorLogger', () => {
    it('creates a logger with bound context', () => {
      const logger = createErrorLogger({
        componentName: 'TestComponent',
        route: '/test',
      });

      const logged = logger.error(new Error('Test error'));

      expect(logged.context.componentName).toBe('TestComponent');
      expect(logged.context.route).toBe('/test');
    });

    it('merges additional context with base context', () => {
      const logger = createErrorLogger({
        componentName: 'TestComponent',
      });

      const logged = logger.error(new Error('Test error'), {
        userId: 'user-789',
      });

      expect(logged.context.componentName).toBe('TestComponent');
      expect(logged.context.userId).toBe('user-789');
    });

    it('provides warning method', () => {
      const logger = createErrorLogger({
        componentName: 'TestComponent',
      });

      const logged = logger.warning('Warning message');

      expect(logged.severity).toBe('warning');
      expect(logged.context.componentName).toBe('TestComponent');
    });

    it('provides critical method', () => {
      const logger = createErrorLogger({
        componentName: 'TestComponent',
      });

      const logged = logger.critical(new Error('Critical error'));

      expect(logged.severity).toBe('critical');
      expect(logged.context.componentName).toBe('TestComponent');
    });
  });
});
