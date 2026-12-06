/**
 * Sentry Edge Runtime Configuration
 *
 * This file configures the Sentry SDK for edge runtime error tracking.
 * It runs in edge functions (middleware, edge API routes) and captures
 * errors from edge computing environments.
 *
 * @see https://docs.sentry.io/platforms/javascript/guides/nextjs/
 */

import * as Sentry from '@sentry/nextjs';
import { redactTokens, redactTransaction } from '@/lib/token-headers';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

// Only initialize Sentry if DSN is configured
if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,

    // Environment identification
    environment: process.env.NODE_ENV,

    // Only enable in production
    enabled: process.env.NODE_ENV === 'production',

    // Release tracking
    release: process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA,

    // Performance monitoring - lower rate for edge to reduce overhead
    tracesSampleRate: 0.05,

    beforeSendTransaction: redactTransaction,

    // PII scrubbing
    beforeSend(event) {
      // R23: no query strings (search text, OAuth codes) or bodies (item text) leave the server.
      if (event.request) {
        delete event.request.query_string;
        delete event.request.data;
        if (event.request.url) event.request.url = redactTokens(event.request.url.split('?')[0]);
      }
      if (event.request?.cookies) {
        event.request.cookies = {};
      }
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
  });
}
