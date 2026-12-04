import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs/config';

// Determine if we're in development mode
const isDevelopment = process.env.NODE_ENV === 'development';

// CSP directives that differ between dev and prod
// Development needs 'unsafe-eval' for Next.js hot reload and Fast Refresh
// Production removes it for stronger XSS protection
const scriptSrcDirective = isDevelopment
  ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" // Dev: needed for hot reload
  : "script-src 'self' 'unsafe-inline'"; // Prod: no unsafe-eval for XSS protection

// Production CSP includes report-uri for violation monitoring
const cspReportDirective = isDevelopment ? '' : '; report-uri /api/csp-report';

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
    // Control referrer information
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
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
  {
    // Content Security Policy
    // camera and mediaDevices needed for QR scanning and photo capture
    // Development allows unsafe-eval for hot reload, production does not
    key: 'Content-Security-Policy',
    value:
      [
        "default-src 'self'",
        scriptSrcDirective,
        "style-src 'self' 'unsafe-inline'", // Tailwind uses inline styles
        "img-src 'self' data: blob: https:",
        "font-src 'self'",
        "connect-src 'self' https://api.anthropic.com https://*.ingest.sentry.io", // Claude API + Sentry
        "media-src 'self' blob:",
        "worker-src 'self'", // Service worker for PWA
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ') + cspReportDirective,
  },
];

const nextConfig: NextConfig = {
  // Security headers apply to all routes
  async headers() {
    return [
      {
        // Apply to all routes
        source: '/:path*',
        headers: securityHeaders,
      },
    ];
  },

  // Standalone output for Docker deployments
  // Creates a minimal production build with all dependencies
  output: process.env.CAPACITOR_BUILD === 'true' ? 'export' : 'standalone',

  // Enable static export for Capacitor native app builds
  // Set CAPACITOR_BUILD=true when building for native
  ...(process.env.CAPACITOR_BUILD === 'true' && {
    // Disable image optimization for static export
    images: {
      unoptimized: true,
    },
    // Trailing slashes help with static file routing
    trailingSlash: true,
  }),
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
