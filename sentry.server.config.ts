/**
 * Sentry Server-Side Configuration
 *
 * This file configures the Sentry SDK for server-side (Node.js) error tracking.
 * It runs on the server and captures errors from API routes, server components,
 * and other server-side code.
 *
 * @see https://docs.sentry.io/platforms/javascript/guides/nextjs/
 */

import * as Sentry from '@sentry/nextjs';
import { initSentryErrorReporter } from '@/lib/sentry';
import { redactTokens } from '@/lib/token-headers';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

// Only initialize Sentry if DSN is configured
if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,

    // Environment identification
    environment: process.env.NODE_ENV,

    // Only enable in production to avoid noise during development
    enabled: process.env.NODE_ENV === 'production',

    // Release tracking for correlating errors with deployments
    release: process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA,

    // Performance monitoring sample rate
    tracesSampleRate: 0.1,

    // Configure which errors to ignore
    ignoreErrors: [
      // Expected authentication failures
      'NEXT_NOT_FOUND',
      // API validation errors (these are expected)
      'ZodError',
    ],

    // PII scrubbing - remove sensitive data before sending
    beforeSend(event) {
      // R23: no query strings (search text, OAuth codes) or bodies (item text) leave the server.
      if (event.request) {
        delete event.request.query_string;
        delete event.request.data;
        if (event.request.url) event.request.url = redactTokens(event.request.url.split('?')[0]);
      }
      // Scrub cookies from request data
      if (event.request?.cookies) {
        event.request.cookies = {};
      }

      // Scrub authorization headers
      if (event.request?.headers) {
        const headers = event.request.headers as Record<string, string>;
        if (headers['authorization']) {
          headers['authorization'] = '[REDACTED]';
        }
        if (headers['cookie']) {
          headers['cookie'] = '[REDACTED]';
        }
      }

      // Scrub sensitive context data
      if (event.contexts) {
        // Remove any potential password fields from context
        const scrubSensitive = (obj: Record<string, unknown>) => {
          const sensitiveKeys = ['password', 'token', 'secret', 'apiKey', 'api_key'];
          for (const key of Object.keys(obj)) {
            if (sensitiveKeys.some((sk) => key.toLowerCase().includes(sk))) {
              obj[key] = '[REDACTED]';
            }
          }
        };

        for (const [, contextValue] of Object.entries(event.contexts)) {
          if (typeof contextValue === 'object' && contextValue !== null) {
            scrubSensitive(contextValue as Record<string, unknown>);
          }
        }
      }

      return event;
    },

    // R23: link tokens sit in the path.
    beforeSendTransaction(event) {
      if (event.request?.url) event.request.url = redactTokens(event.request.url.split('?')[0]);
      if (event.transaction) event.transaction = redactTokens(event.transaction);
      return event;
    },
  });

  // Connect error-logger to Sentry
  initSentryErrorReporter();
}
