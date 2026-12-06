/**
 * Next.js Proxy - Authentication & Rate Limiting
 *
 * Handles:
 * 1. Authentication - redirects unauthenticated users to sign in
 * 2. Rate limiting - protects API routes from abuse
 *
 * Rate limits:
 * - /api/auth/* - 5 req/min per IP (brute force protection)
 * - /api/oauth/* - 60 req/min per IP (R10)
 * - /api/health, /api/mcp - EXEMPT (MCP counts per principal in Postgres)
 * - /api/capture/*, /api/v/* - per IP (link tokens carry no session); non-GET to /v/ and /api/v/ is 405
 * - /api/* - 100 req/min per user (general API protection)
 *
 * The OAuth consent page gets its own CSP, naming its redirect URI's origin in form-action.
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { getToken } from 'next-auth/jwt';
import { CONSENT_PATH, contentSecurityPolicy } from '@/lib/csp';
import {
  RATE_LIMITS,
  checkRateLimit,
  getClientIdentifier,
  getRateLimitHeaders,
  isRateLimitEnabled,
  type RateLimitConfig,
} from '@/lib/rate-limit';
import { MAX_BODY_BYTES } from '@/lib/upload-limits';
import { TOKEN_HEADERS } from '@/lib/token-headers';

// ============================================================================
// Rate Limiting
// ============================================================================

function getRateLimitConfigForPath(
  pathname: string
): { config: RateLimitConfig; keyType: 'ip' | 'user' } | null {
  if (pathname === '/api/health') return null;
  // MCP counts per principal in Postgres (R10).
  if (pathname === '/api/mcp') return null;
  // Link tokens are bearer access without a session: counted per address.
  if (pathname.startsWith('/api/v/')) return { config: RATE_LIMITS.view, keyType: 'ip' };
  if (pathname.startsWith('/api/capture/')) return { config: RATE_LIMITS.api, keyType: 'ip' };
  if (pathname.startsWith('/api/auth/')) {
    return { config: RATE_LIMITS.auth, keyType: 'ip' };
  }
  if (pathname.startsWith('/api/oauth/')) {
    return { config: RATE_LIMITS.oauth, keyType: 'ip' };
  }
  if (pathname.startsWith('/api/')) {
    return { config: RATE_LIMITS.api, keyType: 'user' };
  }
  return null;
}

// ============================================================================
// Authentication
// ============================================================================

const publicRoutes = [
  '/auth/signin',
  '/auth/signup',
  '/api/auth',
  '/api/health',
  '/.well-known/',
  // View and capture links open by their token alone (R16, R17).
  '/v/',
  '/capture/',
];

/** Listing pages: policies, support and docs (R24). */
const publicPages = new Set(['/privacy', '/terms', '/support', '/docs']);

/** A view link never writes (R16). */
const isViewPath = (pathname: string) =>
  pathname.startsWith('/v/') || pathname.startsWith('/api/v/');

function isPublicRoute(pathname: string): boolean {
  return publicPages.has(pathname) || publicRoutes.some((route) => pathname.startsWith(route));
}

/**
 * The consent page's headers: the app CSP with the pending request's redirect origin in form-action
 * (the global CSP when the request is unknown), no framing, no caching, no referrer.
 */
async function consentHeaders(request: NextRequest): Promise<Record<string, string>> {
  const handle = request.nextUrl.searchParams.get('request');
  // Loaded here, not at module load: only this path needs the database.
  const { ServiceFactory } = await import('@/lib/service-factory');
  const pending = handle
    ? await ServiceFactory.getInstance().getOAuthService().pendingRequest(handle)
    : null;
  const formAction = pending ? [new URL(pending.redirectUri).origin] : [];
  return {
    'Content-Security-Policy': contentSecurityPolicy(formAction),
    'X-Frame-Options': 'DENY',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  };
}

// ============================================================================
// Main Proxy Function
// ============================================================================

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Bodies past the proxy's buffer reach routes cut off; refuse them while the declared length is still visible.
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: 'files are limited to 10 MB', code: 'INVALID_INPUT', field: 'bytes' },
      { status: 413 }
    );
  }

  if (isViewPath(pathname) && request.method !== 'GET' && request.method !== 'HEAD') {
    return NextResponse.json(
      { error: 'view links are read-only' },
      { status: 405, headers: { Allow: 'GET, HEAD', ...TOKEN_HEADERS } }
    );
  }

  // --- Rate Limiting (API routes only) ---
  if (pathname.startsWith('/api/') && isRateLimitEnabled()) {
    const rateLimitInfo = getRateLimitConfigForPath(pathname);

    if (rateLimitInfo) {
      let identifier: string;

      if (rateLimitInfo.keyType === 'user') {
        try {
          const token = await getToken({
            req: request,
            secret: process.env.AUTH_SECRET,
          });
          identifier = token?.sub ? `user:${token.sub}` : `ip:${getClientIdentifier(request)}`;
        } catch {
          identifier = `ip:${getClientIdentifier(request)}`;
        }
      } else {
        identifier = `ip:${getClientIdentifier(request)}`;
      }

      const result = await checkRateLimit(identifier, rateLimitInfo.config);
      const headers = getRateLimitHeaders(result);

      if (!result.allowed) {
        return new NextResponse(
          JSON.stringify({ error: 'Too Many Requests', retryAfter: result.resetIn }),
          { status: 429, headers: { 'Content-Type': 'application/json', ...headers } }
        );
      }

      // Add rate limit headers to successful API responses
      const response = NextResponse.next();
      Object.entries(headers).forEach(([key, value]) => {
        response.headers.set(key, value);
      });
      return response;
    }
  }

  // --- Authentication (non-API routes) ---
  if (!pathname.startsWith('/api/') && !isPublicRoute(pathname)) {
    const session = await auth();

    if (!session) {
      const signInUrl = new URL('/auth/signin', request.url);
      signInUrl.searchParams.set('callbackUrl', `${pathname}${request.nextUrl.search}`);
      return NextResponse.redirect(signInUrl);
    }
  }

  if (pathname === CONSENT_PATH) {
    const response = NextResponse.next();
    for (const [k, v] of Object.entries(await consentHeaders(request))) response.headers.set(k, v);
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public files (public folder)
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
