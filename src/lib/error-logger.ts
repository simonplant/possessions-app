/**
 * Error Logger Service
 *
 * Provides centralized error logging with context, severity levels,
 * and structured output for monitoring and debugging.
 *
 * In production, errors are sent to the configured error reporting service
 * (Sentry, Datadog, etc.) via the reportError hook.
 */

export type ErrorSeverity = 'warning' | 'error' | 'critical';

/**
 * Error reporting callback type
 * Implement this to send errors to your error reporting service
 */
export type ErrorReporter = (error: LoggedError, originalError: Error) => void;

// Configurable error reporter - set via setErrorReporter()
let errorReporter: ErrorReporter | null = null;

/**
 * Set the error reporter for production error tracking
 * Call this once at app startup with your error service integration
 *
 * @example
 * // In your app initialization:
 * import * as Sentry from '@sentry/nextjs';
 * import { setErrorReporter } from '@/lib/error-logger';
 *
 * setErrorReporter((loggedError, originalError) => {
 *   Sentry.withScope((scope) => {
 *     scope.setLevel(loggedError.severity === 'warning' ? 'warning' : 'error');
 *     scope.setUser({ id: loggedError.context.userId });
 *     scope.setTags({
 *       route: loggedError.context.route,
 *       userAction: loggedError.context.userAction,
 *       component: loggedError.context.componentName,
 *     });
 *     scope.setExtras(loggedError.context.metadata || {});
 *     Sentry.captureException(originalError);
 *   });
 * });
 */
export function setErrorReporter(reporter: ErrorReporter): void {
  errorReporter = reporter;
}

export interface ErrorContext {
  /** User ID if available from session */
  userId?: string;
  /** The action user was performing when error occurred */
  userAction?: string;
  /** Current route/page */
  route?: string;
  /** Additional context data */
  metadata?: Record<string, unknown>;
  /** Component name where error originated */
  componentName?: string;
  /** Whether this is a client-side or server-side error */
  environment?: 'client' | 'server';
}

export interface LoggedError {
  /** ISO timestamp when error occurred */
  timestamp: string;
  /** Error severity level */
  severity: ErrorSeverity;
  /** Error message */
  message: string;
  /** Stack trace if available */
  stack?: string;
  /** Error digest from Next.js if available */
  digest?: string;
  /** Additional context */
  context: ErrorContext;
}

/**
 * Format error for console output with clear visual distinction
 */
function formatErrorForConsole(loggedError: LoggedError): string {
  const severityIcons: Record<ErrorSeverity, string> = {
    warning: '⚠️',
    error: '❌',
    critical: '🚨',
  };

  const lines = [
    `${severityIcons[loggedError.severity]} [${loggedError.severity.toUpperCase()}] ${loggedError.timestamp}`,
    `Message: ${loggedError.message}`,
  ];

  if (loggedError.digest) {
    lines.push(`Error ID: ${loggedError.digest}`);
  }

  if (loggedError.context.userId) {
    lines.push(`User: ${loggedError.context.userId}`);
  }

  if (loggedError.context.userAction) {
    lines.push(`Action: ${loggedError.context.userAction}`);
  }

  if (loggedError.context.route) {
    lines.push(`Route: ${loggedError.context.route}`);
  }

  if (loggedError.context.componentName) {
    lines.push(`Component: ${loggedError.context.componentName}`);
  }

  if (loggedError.context.environment) {
    lines.push(`Environment: ${loggedError.context.environment}`);
  }

  if (loggedError.context.metadata && Object.keys(loggedError.context.metadata).length > 0) {
    lines.push(`Metadata: ${JSON.stringify(loggedError.context.metadata)}`);
  }

  if (loggedError.stack) {
    lines.push(`Stack:\n${loggedError.stack}`);
  }

  return lines.join('\n');
}

/**
 * Convert an unknown error to an Error object
 */
export function normalizeError(error: unknown): Error {
  if (error instanceof Error && 'query' in error && 'params' in error) {
    // A failed ORM query carries the SQL and its parameter values (item text, snapshots): keep only the driver's error.
    const cause = error.cause as { code?: string; message?: string } | undefined;
    const safe = new Error(
      `Database query failed${cause?.code ? ` (${cause.code})` : ''}: ${cause?.message ?? 'unknown'}`
    );
    safe.stack = `${safe.message}\n${(error.stack ?? '')
      .split('\n')
      .filter((l) => l.trimStart().startsWith('at '))
      .join('\n')}`;
    return safe;
  }
  if (error instanceof Error) {
    return error;
  }
  if (typeof error === 'string') {
    return new Error(error);
  }
  return new Error(String(error));
}

/**
 * Determine error severity based on error type and context
 */
function determineSeverity(error: Error, providedSeverity?: ErrorSeverity): ErrorSeverity {
  if (providedSeverity) {
    return providedSeverity;
  }

  // Critical errors that should alert immediately
  const criticalPatterns = [/database/i, /out of memory/i, /fatal/i, /unrecoverable/i];

  // Warning-level errors (expected failures)
  const warningPatterns = [/network/i, /timeout/i, /abort/i, /cancel/i];

  const message = error.message || '';

  for (const pattern of criticalPatterns) {
    if (pattern.test(message)) {
      return 'critical';
    }
  }

  for (const pattern of warningPatterns) {
    if (pattern.test(message)) {
      return 'warning';
    }
  }

  return 'error';
}

/**
 * Log an error with full context
 */
export function logError(
  error: unknown,
  context: ErrorContext = {},
  severity?: ErrorSeverity
): LoggedError {
  const normalizedError = normalizeError(error);
  const digest = (error as Error & { digest?: string })?.digest;

  const loggedError: LoggedError = {
    timestamp: new Date().toISOString(),
    severity: determineSeverity(normalizedError, severity),
    message: normalizedError.message,
    stack: normalizedError.stack,
    digest,
    context: {
      ...context,
      environment: context.environment ?? (typeof window === 'undefined' ? 'server' : 'client'),
    },
  };

  // Output to console with formatting based on severity
  const formattedMessage = formatErrorForConsole(loggedError);

  switch (loggedError.severity) {
    case 'critical':
      console.error('='.repeat(60));
      console.error(formattedMessage);
      console.error('='.repeat(60));
      break;
    case 'error':
      console.error(formattedMessage);
      break;
    case 'warning':
      console.warn(formattedMessage);
      break;
  }

  // Send to error reporting service if configured
  if (errorReporter && process.env.NODE_ENV === 'production') {
    try {
      errorReporter(loggedError, normalizedError);
    } catch (reporterError) {
      // Don't let error reporter failures crash the app
      console.error('Error reporter failed:', reporterError);
    }
  }

  return loggedError;
}

/**
 * Log a warning (convenience wrapper)
 */
export function logWarning(message: string, context: ErrorContext = {}): LoggedError {
  return logError(new Error(message), context, 'warning');
}

/**
 * Log a critical error (convenience wrapper)
 */
export function logCritical(error: unknown, context: ErrorContext = {}): LoggedError {
  return logError(error, context, 'critical');
}

/**
 * Create an error logger bound to a specific component/context
 * Useful for creating component-specific loggers
 */
export function createErrorLogger(baseContext: ErrorContext) {
  return {
    error: (error: unknown, additionalContext?: ErrorContext) =>
      logError(error, { ...baseContext, ...additionalContext }),
    warning: (message: string, additionalContext?: ErrorContext) =>
      logWarning(message, { ...baseContext, ...additionalContext }),
    critical: (error: unknown, additionalContext?: ErrorContext) =>
      logCritical(error, { ...baseContext, ...additionalContext }),
  };
}

/**
 * Get current route from window.location (client-side only)
 */
export function getCurrentRoute(): string | undefined {
  if (typeof window !== 'undefined') {
    return window.location.pathname;
  }
  return undefined;
}
