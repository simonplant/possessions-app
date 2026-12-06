/**
 * Sentry Error Reporting Integration
 *
 * This module connects the error-logger to Sentry.
 * Sentry SDK is initialized in the config files:
 * - src/instrumentation-client.ts (browser)
 * - sentry.server.config.ts (Node.js server)
 * - sentry.edge.config.ts (edge runtime)
 *
 * This file registers the error reporter that forwards logError() calls to Sentry.
 *
 * @see https://docs.sentry.io/platforms/javascript/guides/nextjs/
 */

import * as Sentry from '@sentry/nextjs';
import { setErrorReporter, type LoggedError } from './error-logger';

/**
 * Map error severity to Sentry severity level
 */
function mapSeverityToSentryLevel(
  severity: LoggedError['severity']
): 'fatal' | 'error' | 'warning' {
  switch (severity) {
    case 'critical':
      return 'fatal';
    case 'warning':
      return 'warning';
    case 'error':
    default:
      return 'error';
  }
}

/**
 * Register the Sentry error reporter
 * This connects logError() calls to Sentry.captureException()
 */
export function registerSentryErrorReporter(): void {
  // Only register if Sentry DSN is configured
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) {
    return;
  }

  setErrorReporter((loggedError: LoggedError, originalError: Error) => {
    Sentry.withScope((scope) => {
      // Set severity level
      scope.setLevel(mapSeverityToSentryLevel(loggedError.severity));

      // Set user context (AC #5: User context attached to error reports)
      if (loggedError.context.userId) {
        scope.setUser({ id: loggedError.context.userId });
      }

      // Set tags for filtering and grouping
      const tags: Record<string, string> = {};
      if (loggedError.context.route) {
        tags.route = loggedError.context.route;
      }
      if (loggedError.context.userAction) {
        tags.userAction = loggedError.context.userAction;
      }
      if (loggedError.context.componentName) {
        tags.component = loggedError.context.componentName;
      }
      if (loggedError.context.environment) {
        tags.errorEnvironment = loggedError.context.environment;
      }
      if (Object.keys(tags).length > 0) {
        scope.setTags(tags);
      }

      // Set extra context data
      if (loggedError.context.metadata) {
        scope.setExtras(loggedError.context.metadata);
      }

      // Set error digest as fingerprint for deduplication
      if (loggedError.digest) {
        scope.setFingerprint([loggedError.digest]);
      }

      // Capture the exception
      Sentry.captureException(originalError);
    });
  });
}

/**
 * Initialize Sentry error reporter
 * Call this from src/instrumentation-client.ts and sentry.server.config.ts
 * after Sentry.init() to connect error-logger to Sentry
 */
export function initSentryErrorReporter(): void {
  registerSentryErrorReporter();
}
