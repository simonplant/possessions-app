/**
 * Sentry Client-Side Configuration
 *
 * This file configures the Sentry SDK for client-side (browser) error tracking.
 * It runs in the browser and captures JavaScript errors, unhandled promise rejections,
 * and performance data.
 *
 * @see https://docs.sentry.io/platforms/javascript/guides/nextjs/
 */

import * as Sentry from '@sentry/nextjs';
import { initSentryErrorReporter } from '@/lib/sentry';
import { redactTokens, redactTransaction } from '@/lib/token-headers';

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
    // Uses SENTRY_RELEASE env var if set, otherwise falls back to Git SHA
    release: process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA,

    // Performance monitoring sample rate (0-1)
    // Sample 10% of transactions in production
    tracesSampleRate: 0.1,

    // Session replay configuration for debugging user sessions
    // Sample 10% of normal sessions, 100% of sessions with errors
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,

    // Configure which errors to ignore
    ignoreErrors: [
      // Browser extension errors
      'ResizeObserver loop limit exceeded',
      'ResizeObserver loop completed with undelivered notifications',
      // Network errors that are expected in offline scenarios
      'Failed to fetch',
      'NetworkError when attempting to fetch resource',
      'Load failed',
      // User-initiated navigation
      'AbortError',
    ],

    // PII scrubbing - remove sensitive data before sending
    beforeSend(event) {
      // R23: link tokens sit in the page path.
      if (event.request?.url) event.request.url = redactTokens(event.request.url.split('?')[0]);
      // R23: no query strings (search text, consent handles) leave the browser.
      if (event.request) delete event.request.query_string;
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

      return event;
    },

    beforeSendTransaction: redactTransaction,

    // Breadcrumb filtering - limit stored navigation history
    beforeBreadcrumb(breadcrumb) {
      // Filter out noisy console logs
      if (breadcrumb.category === 'console' && breadcrumb.level === 'debug') {
        return null;
      }
      // R23: navigation and xhr breadcrumbs carry token URLs.
      for (const key of ['url', 'from', 'to']) {
        const v = breadcrumb.data?.[key];
        if (typeof v === 'string')
          breadcrumb.data = { ...breadcrumb.data, [key]: redactTokens(v.split('?')[0]) };
      }
      return breadcrumb;
    },
  });

  // Connect error-logger to Sentry
  initSentryErrorReporter();
}
