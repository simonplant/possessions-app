import type { NextConfig } from 'next';

// Security headers for production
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
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // Next.js requires unsafe-inline/eval in dev
      "style-src 'self' 'unsafe-inline'", // Tailwind uses inline styles
      "img-src 'self' data: blob: https:",
      "font-src 'self'",
      "connect-src 'self' https://api.anthropic.com", // Claude API
      "media-src 'self' blob:",
      "worker-src 'self'", // Service worker for PWA
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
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

export default nextConfig;
