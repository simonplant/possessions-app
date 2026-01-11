/**
 * Sentry Error Reporting Integration
 *
 * To enable Sentry error reporting:
 *
 * 1. Install Sentry:
 *    npm install @sentry/nextjs
 *
 * 2. Add your Sentry DSN to environment:
 *    NEXT_PUBLIC_SENTRY_DSN=https://xxx@xxx.ingest.sentry.io/xxx
 *    SENTRY_AUTH_TOKEN=xxx (for source maps)
 *
 * 3. Run Sentry wizard to generate config files:
 *    npx @sentry/wizard@latest -i nextjs
 *
 * 4. Import this file in your app initialization (e.g., layout.tsx):
 *    import '@/lib/sentry';
 *
 * The integration will automatically:
 * - Capture all errors logged via logError()
 * - Include user context, route, and metadata
 * - Upload source maps for readable stack traces
 */

import { setErrorReporter, type LoggedError } from './error-logger';

// Sentry SDK types (minimal interface for our needs)
interface SentryScope {
  setLevel(level: 'fatal' | 'error' | 'warning' | 'info' | 'debug'): void;
  setUser(user: { id?: string }): void;
  setTags(tags: Record<string, string>): void;
  setExtras(extras: Record<string, unknown>): void;
  setFingerprint(fingerprint: string[]): void;
}

interface SentrySDK {
  init(options: Record<string, unknown>): void;
  withScope(callback: (scope: SentryScope) => void): void;
  captureException(error: Error): void;
}

/**
 * Initialize Sentry if DSN is configured
 */
async function initSentry(): Promise<void> {
  // Only initialize if Sentry DSN is configured
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) {
    return;
  }

  try {
    // Dynamic import to avoid loading Sentry if not installed
    const sentryModule = '@sentry/nextjs';
    const Sentry = (await import(/* webpackIgnore: true */ sentryModule)) as unknown as SentrySDK;

    Sentry.init({
      dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
      environment: process.env.NODE_ENV,
      enabled: process.env.NODE_ENV === 'production',

      // Performance monitoring sample rate (0-1)
      tracesSampleRate: 0.1,

      // Session replay for debugging (optional)
      replaysSessionSampleRate: 0.1,
      replaysOnErrorSampleRate: 1.0,

      // Don't send PII
      beforeSend(event: { request?: { cookies?: Record<string, string> } }) {
        // Scrub sensitive data
        if (event.request?.cookies) {
          event.request.cookies = {};
        }
        return event;
      },
    });

    // Connect to error-logger
    setErrorReporter((loggedError: LoggedError, originalError: Error) => {
      Sentry.withScope((scope: SentryScope) => {
        // Set severity level
        scope.setLevel(
          loggedError.severity === 'critical'
            ? 'fatal'
            : loggedError.severity === 'warning'
              ? 'warning'
              : 'error'
        );

        // Set user context
        if (loggedError.context.userId) {
          scope.setUser({ id: loggedError.context.userId });
        }

        // Set tags for filtering
        scope.setTags({
          route: loggedError.context.route ?? 'unknown',
          userAction: loggedError.context.userAction ?? 'unknown',
          component: loggedError.context.componentName ?? 'unknown',
          environment: loggedError.context.environment ?? 'unknown',
        });

        // Set extra context
        if (loggedError.context.metadata) {
          scope.setExtras(loggedError.context.metadata);
        }

        // Set error digest as fingerprint for deduplication
        if (loggedError.digest) {
          scope.setFingerprint([loggedError.digest]);
        }

        Sentry.captureException(originalError);
      });
    });

    console.log('Sentry error reporting initialized');
  } catch {
    // Sentry not installed - this is fine, just skip initialization
    if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
      console.warn(
        'NEXT_PUBLIC_SENTRY_DSN is set but @sentry/nextjs is not installed.',
        'Run: npm install @sentry/nextjs'
      );
    }
  }
}

// Initialize on module load
initSentry();

export {};
