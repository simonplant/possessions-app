/**
 * Next.js Proxy - Authentication & Rate Limiting
 *
 * Handles:
 * 1. Authentication - redirects unauthenticated users to sign in
 * 2. Rate limiting - protects API routes from abuse
 *
 * Rate limits:
 * - /api/auth/* - 5 req/min per IP (brute force protection)
 * - /api/health - EXEMPT (load balancer checks)
 * - /api/* - 100 req/min per user (general API protection)
 */

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth/config';
import { getToken } from 'next-auth/jwt';
import { MAX_BODY_BYTES } from '@/lib/upload-limits';

// ============================================================================
// Rate Limiting
// ============================================================================

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetIn: number;
  limit: number;
}

interface RateLimitConfig {
  limit: number;
  windowSeconds: number;
  keyPrefix: string;
}

const AUTH_LIMIT = parseInt(process.env.RATE_LIMIT_AUTH_LIMIT ?? '5', 10);
const AUTH_WINDOW = parseInt(process.env.RATE_LIMIT_AUTH_WINDOW ?? '60', 10);
const API_LIMIT = parseInt(process.env.RATE_LIMIT_API_LIMIT ?? '100', 10);
const API_WINDOW = parseInt(process.env.RATE_LIMIT_API_WINDOW ?? '60', 10);

const RATE_LIMITS: Record<'auth' | 'api', RateLimitConfig> = {
  auth: { limit: AUTH_LIMIT, windowSeconds: AUTH_WINDOW, keyPrefix: 'rl:auth' },
  api: { limit: API_LIMIT, windowSeconds: API_WINDOW, keyPrefix: 'rl:api' },
};

function isRateLimitEnabled(): boolean {
  return process.env.RATE_LIMIT_ENABLED?.toLowerCase() !== 'false';
}

function getClientIdentifier(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp;
  }
  const ua = request.headers.get('user-agent') ?? '';
  let hash = 0;
  for (let i = 0; i < ua.length; i++) {
    hash = (hash << 5) - hash + ua.charCodeAt(i);
    hash = hash & hash;
  }
  return `anon-${Math.abs(hash).toString(36)}`;
}

// In-memory rate limit store (Edge runtime compatible)
const memoryStore = new Map<string, { count: number; resetAt: number }>();
let lastCleanup = Date.now();

function cleanupMemoryStore(): void {
  const now = Date.now();
  for (const [key, value] of memoryStore) {
    if (value.resetAt <= now) {
      memoryStore.delete(key);
    }
  }
}

async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const now = Date.now();
  const key = `${config.keyPrefix}:${identifier}`;

  if (now - lastCleanup > 60000) {
    cleanupMemoryStore();
    lastCleanup = now;
  }

  const existing = memoryStore.get(key);
  const windowMs = config.windowSeconds * 1000;

  if (!existing || existing.resetAt <= now) {
    memoryStore.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: config.limit - 1,
      resetIn: config.windowSeconds,
      limit: config.limit,
    };
  }

  existing.count++;
  const allowed = existing.count <= config.limit;
  const resetIn = Math.ceil((existing.resetAt - now) / 1000);

  return {
    allowed,
    remaining: Math.max(0, config.limit - existing.count),
    resetIn,
    limit: config.limit,
  };
}

function getRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': result.limit.toString(),
    'X-RateLimit-Remaining': result.remaining.toString(),
    'X-RateLimit-Reset': Math.ceil(Date.now() / 1000 + result.resetIn).toString(),
  };
  if (!result.allowed) {
    headers['Retry-After'] = result.resetIn.toString();
  }
  return headers;
}

function getRateLimitConfigForPath(
  pathname: string
): { config: RateLimitConfig; keyType: 'ip' | 'user' } | null {
  if (pathname === '/api/health') return null;
  // MCP counts per principal in Postgres (R10).
  if (pathname === '/api/mcp') return null;
  if (pathname.startsWith('/api/auth/')) {
    return { config: RATE_LIMITS.auth, keyType: 'ip' };
  }
  if (pathname.startsWith('/api/')) {
    return { config: RATE_LIMITS.api, keyType: 'user' };
  }
  return null;
}

// ============================================================================
// Authentication
// ============================================================================

const publicRoutes = ['/auth/signin', '/auth/signup', '/api/auth', '/api/health'];

function isPublicRoute(pathname: string): boolean {
  return publicRoutes.some((route) => pathname.startsWith(route));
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
      signInUrl.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(signInUrl);
    }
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
