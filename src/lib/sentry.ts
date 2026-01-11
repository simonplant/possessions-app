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

// Only initialize if Sentry DSN is configured
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  // Dynamic import to avoid loading Sentry if not configured
  import('@sentry/nextjs')
    .then((Sentry) => {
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
        beforeSend(event) {
          // Scrub sensitive data
          if (event.request?.cookies) {
            event.request.cookies = {};
          }
          return event;
        },
      });

      // Connect to error-logger
      setErrorReporter((loggedError: LoggedError, originalError: Error) => {
        Sentry.withScope((scope) => {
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
    })
    .catch((error) => {
      console.warn('Failed to initialize Sentry:', error.message);
      console.warn('Install @sentry/nextjs to enable error reporting');
    });
}

export {};
