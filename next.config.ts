import type { NextConfig } from 'next';
import { MAX_BODY_BYTES } from './src/lib/upload-limits';
import { CONSENT_PATH, contentSecurityPolicy } from './src/lib/csp';
import { TOKEN_HEADERS, TOKEN_PATHS } from './src/lib/token-headers';
import { withSentryConfig } from '@sentry/nextjs/config';

// Security headers for all environments
const securityHeaders = [
  {
    // Prevent clickjacking attacks
    key: 'X-Frame-Options',
    value: 'DENY',
  },
  {
    // Prevent MIME type sniffing
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    // Enable XSS protection in older browsers
    key: 'X-XSS-Protection',
    value: '1; mode=block',
  },
  {
    // DNS prefetch control
    key: 'X-DNS-Prefetch-Control',
    value: 'on',
  },
  {
    // Enforce HTTPS (1 year, include subdomains, allow preload)
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains',
  },
  {
    // Permissions policy - allow camera for QR scanning/photo capture, disable unnecessary features
    key: 'Permissions-Policy',
    value: 'camera=(self), geolocation=(), microphone=(), interest-cohort=()',
  },
];

// Every route but the consent page, whose CSP names its redirect origin (set in src/proxy.ts).
const pageHeaders = [
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Content-Security-Policy', value: contentSecurityPolicy() },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: `/:path((?!${CONSENT_PATH.slice(1)}$).*)`, headers: pageHeaders },
      // Last, so its Referrer-Policy overrides pageHeaders' on link pages and routes (R23).
      ...TOKEN_PATHS.map((p) => ({
        source: `${p}:path*`,
        headers: Object.entries(TOKEN_HEADERS).map(([key, value]) => ({ key, value })),
      })),
    ];
  },

  // Standalone output for Docker deployments
  output: 'standalone',

  // The proxy buffers bodies up to this; larger uploads reach the route whole and get its 413.
  experimental: { proxyClientMaxBodySize: MAX_BODY_BYTES + 1 },
};

// Wrap with Sentry for source maps and error tracking
// Only applies if NEXT_PUBLIC_SENTRY_DSN is set
export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://github.com/getsentry/sentry-webpack-plugin#options

  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,

  // Only upload source maps in production builds
  silent: !process.env.CI,

  // Upload source maps to Sentry for readable stack traces
  // Requires SENTRY_AUTH_TOKEN environment variable
  sourcemaps: {
    deleteSourcemapsAfterUpload: true,
  },

  // Disable Sentry telemetry
  telemetry: false,

  // Route handler and middleware options
  widenClientFileUpload: true,

  // Automatically tree-shake Sentry debug statements for smaller bundles
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
    excludeReplayIframe: true,
    excludeReplayShadowDom: true,
  },

  // Tunneling for ad blockers (optional - disabled by default)
  // tunnelRoute: '/monitoring',
});
