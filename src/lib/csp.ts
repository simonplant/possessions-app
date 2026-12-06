/**
 * The app's Content-Security-Policy. `formAction` adds sources to `form-action 'self'`: the consent page
 * names its redirect URI's origin, because Chrome applies form-action to the redirect after a form POST.
 * Development allows 'unsafe-eval' for hot reload; production reports violations.
 */
export function contentSecurityPolicy(formAction: string[] = []): string {
  const dev = process.env.NODE_ENV === 'development';
  return [
    "default-src 'self'",
    dev ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'", // Tailwind uses inline styles
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    "connect-src 'self' https://api.anthropic.com https://*.ingest.sentry.io",
    "media-src 'self' blob:",
    "worker-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    ["form-action 'self'", ...formAction].join(' '),
    ...(dev ? [] : ['report-uri /api/csp-report']),
  ].join('; ');
}

/** The consent page sets its own CSP, Referrer-Policy and Cache-Control (src/proxy.ts). */
export const CONSENT_PATH = '/oauth/consent';
